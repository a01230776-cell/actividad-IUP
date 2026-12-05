import { randomUUID, randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { rest } from '../server/db.js';
import { initial, transition, participant, comparison, publicComparison, fail } from '../server/model.js';

const hash = (v) => createHash('sha256').update(v).digest('hex');
const equal = (a, b) =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  a.length > 0 &&
  timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));

// Control básico de tasa por IP en memoria para prevenir abuso sin entorpecer redes compartidas.
const ipBuckets = new Map();

export function resetRateLimits() {
  ipBuckets.clear();
}

function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function enforceRateLimit(key, limit, windowMs, now, message) {
  const prev = ipBuckets.get(key) || [];
  const active = prev.filter((ts) => now - ts < windowMs);
  if (active.length >= limit) {
    ipBuckets.set(key, active);
    fail(message, 429);
  }
  active.push(now);
  ipBuckets.set(key, active);
  if (ipBuckets.size > 5000) {
    for (const [k, list] of ipBuckets) {
      if (!list.some((ts) => now - ts < windowMs)) ipBuckets.delete(k);
    }
  }
}

async function fetchAllRows() {
  const rows = [];
  let offset = 0;
  while (true) {
    const page = await rest(
      `evently_sessions?select=id,state&order=created_at.asc,id.asc&offset=${offset}&limit=500`
    );
    rows.push(...page);
    if (page.length < 500) break;
    offset += 500;
  }
  return rows;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!['GET', 'POST'].includes(req.method)) fail('Método no permitido.', 405);
    if (req.method === 'POST') {
      if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
        fail('Origen no permitido.', 403);
      }
      const fetchSite = req.headers['sec-fetch-site'];
      if (fetchSite && !['same-origin', 'none'].includes(fetchSite)) {
        fail('Origen de petición no permitido.', 403);
      }
    }

    const admin = equal(
      req.headers.authorization,
      `Bearer ${process.env.ADMIN_TOKEN || randomBytes(32).toString('hex')}`
    );

    let body;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
    } catch {
      fail('JSON inválido.');
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Petición inválida.');
    if (Buffer.byteLength(JSON.stringify(body)) > 32000) fail('Petición demasiado grande.', 413);

    if (req.method === 'GET' && req.query?.report === 'all') {
      if (!admin) fail('Acceso restringido.', 401);
      const rows = await fetchAllRows();
      return res.status(200).json(comparison(rows));
    }

    const cookie = (req.headers.cookie || '')
      .split(';')
      .map((v) => v.trim())
      .find((v) => v.startsWith('evently_session='))
      ?.slice(16);

    let id;
    let token;
    let row;
    if (cookie) {
      [id, token] = cookie.split('.');
      if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f]{64}$/.test(token || '')) {
        fail('Sesión inválida.', 401);
      }
      [row] = await rest(`evently_sessions?id=eq.${id}&select=*`);
      if (!row || !equal(row.token_hash, hash(token))) {
        fail('Sesión inválida.', 401);
      }
    }

    const now = Date.now();
    const ip = clientIp(req);

    if (req.method === 'POST' && body.action === 'start') {
      if (row && row.state.status === 'active') {
        return res.status(200).json(participant(id, row.state));
      }
      if (body.consent !== true) fail('El consentimiento es necesario.');
      const kind = body.kind === 'technical' ? 'technical' : 'real';
      if (kind === 'technical' && !admin) {
        fail('Las pruebas técnicas requieren acceso de investigadora.', 401);
      }
      if (kind === 'real' && !admin) {
        // Evita duplicados accidentales inmediatos sobre una sesión recién cerrada sin nueva solicitud explícita
        if (row && row.state.endedAt && now - row.state.endedAt < 3000 && body.newSession !== true) {
          const rows = await fetchAllRows();
          return res.status(200).json(participant(id, row.state, publicComparison(rows, id, now)));
        }
        enforceRateLimit(
          `start:${ip}`,
          12,
          15 * 60 * 1000,
          now,
          'Demasiadas sesiones iniciadas recientemente desde esta red. Espera unos minutos e intenta de nuevo.'
        );
      }

      id = randomUUID();
      token = randomBytes(32).toString('hex');
      const state = initial(kind, now);
      await rest('evently_sessions', {
        method: 'POST',
        body: JSON.stringify({ id, token_hash: hash(token), state, revision: 0 })
      });
      res.setHeader(
        'Set-Cookie',
        `evently_session=${id}.${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${
          process.env.NODE_ENV === 'production' ? '; Secure' : ''
        }`
      );
      return res.status(201).json(participant(id, state));
    }

    if (!row) fail('No hay una sesión en este navegador.', 401);

    if (req.method === 'GET') {
      if (row.state.status !== 'active') {
        const rows = await fetchAllRows();
        return res.status(200).json(participant(id, row.state, publicComparison(rows, id, now)));
      }
      return res.status(200).json(participant(id, row.state));
    }

    if (!admin) {
      enforceRateLimit(
        `mut:${ip}`,
        120,
        60 * 1000,
        now,
        'Demasiadas peticiones en poco tiempo. Espera unos segundos e intenta de nuevo.'
      );
    }

    for (let retry = 0; retry < 4; retry++) {
      const state = transition(row.state, body, now);
      if (state.revision === row.revision) {
        if (state.status !== 'active') {
          const rows = await fetchAllRows();
          return res.status(200).json(participant(id, state, publicComparison(rows, id, now)));
        }
        return res.status(200).json(participant(id, state));
      }
      const saved = await rest(`evently_sessions?id=eq.${id}&revision=eq.${row.revision}`, {
        method: 'PATCH',
        body: JSON.stringify({ state, revision: state.revision })
      });
      if (saved.length) {
        const finalState = saved[0].state;
        if (finalState.status !== 'active') {
          const rows = await fetchAllRows();
          return res.status(200).json(participant(id, finalState, publicComparison(rows, id, now)));
        }
        return res.status(200).json(participant(id, finalState));
      }
      [row] = await rest(`evently_sessions?id=eq.${id}&select=*`);
    }
    fail('Hay otra operación en curso. Reintenta.', 409);
  } catch (e) {
    res.status(e.status || 500).json({
      error: e.status ? e.message : 'Error del servidor. No se confirmó el guardado.'
    });
  }
}
