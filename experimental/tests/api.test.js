// Dobles de prueba aislados en memoria: nunca se escriben participantes ficticios en Supabase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import handler, { resetRateLimits } from '../api/study.js';
import { tasks } from '../server/tasks.js';

const rows = new Map();
process.env.SUPABASE_URL = 'https://unit.invalid';
process.env.SUPABASE_SECRET_KEY = 'unit-secret';
process.env.ADMIN_TOKEN = 'unit-admin';

globalThis.fetch = async (url, options = {}) => {
  const u = new URL(url);
  let result = [];
  if (options.method === 'POST') {
    const row = JSON.parse(options.body);
    rows.set(row.id, row);
    result = [row];
  } else if (options.method === 'PATCH') {
    const id = u.searchParams.get('id').slice(3);
    const revision = Number(u.searchParams.get('revision').slice(3));
    const row = rows.get(id);
    if (row && row.revision === revision) {
      Object.assign(row, JSON.parse(options.body));
      result = [row];
    }
  } else {
    const id = u.searchParams.get('id')?.slice(3);
    result = id ? (rows.has(id) ? [rows.get(id)] : []) : [...rows.values()];
  }
  return { ok: true, status: 200, json: async () => structuredClone(result) };
};

async function request(body, { cookie, admin = false, query = {}, origin, fetchSite, ip = '10.0.0.1' } = {}) {
  const headers = {
    host: 'localhost',
    'x-forwarded-for': ip,
    ...(cookie ? { cookie } : {}),
    ...(admin ? { authorization: 'Bearer unit-admin' } : {}),
    ...(origin ? { origin } : {}),
    ...(fetchSite ? { 'sec-fetch-site': fetchSite } : {})
  };
  const result = { headers: {} };
  const res = {
    setHeader(k, v) {
      result.headers[k] = v;
    },
    status(n) {
      result.status = n;
      return this;
    },
    json(v) {
      result.body = v;
      return this;
    }
  };
  await handler({ method: body ? 'POST' : 'GET', headers, query, body }, res);
  return result;
}

test('API: acceso directo sin código, consentimiento, seguridad admin, idempotencia y comparación anónima', async () => {
  rows.clear();
  resetRateLimits();

  // Requiere consentimiento
  assert.equal((await request({ action: 'start' })).status, 400);
  // Pruebas técnicas y reporte detallado requieren ADMIN_TOKEN
  assert.equal((await request({ action: 'start', consent: true, kind: 'technical' })).status, 401);
  assert.equal((await request(undefined, { query: { report: 'all' } })).status, 401);
  // Protección contra orígenes externos
  assert.equal((await request({ action: 'start', consent: true }, { origin: 'https://evil.invalid' })).status, 403);
  assert.equal((await request({ action: 'start', consent: true }, { fetchSite: 'cross-site' })).status, 403);

  // Sesión técnica (excluida de reales)
  const tech = await request({ action: 'start', consent: true, kind: 'technical' }, { admin: true });
  assert.equal(tech.status, 201);
  const techCookie = tech.headers['Set-Cookie'].split(';')[0];
  await request({ action: 'abandon', requestId: randomUUID() }, { cookie: techCookie });

  // Participante real entra directamente sin código ni registro
  const real1 = await request({ action: 'start', consent: true }, { ip: '10.0.0.2' });
  assert.equal(real1.status, 201);
  assert.equal(real1.body.kind, 'real');
  assert(!JSON.stringify(real1.body).includes('expected'));
  const cookie1 = real1.headers['Set-Cookie'].split(';')[0];
  assert(cookie1.includes('evently_session='));
  assert(real1.headers['Set-Cookie'].includes('HttpOnly'));

  // Reanudación sin duplicar sesión si la misma cookie intenta start de nuevo
  const dupStart = await request({ action: 'start', consent: true }, { cookie: cookie1, ip: '10.0.0.2' });
  assert.equal(dupStart.status, 200);
  assert.equal(dupStart.body.id, real1.body.id);

  // Sincronización automática e idempotencia
  const syncCmd = {
    action: 'sync',
    task: 0,
    requestId: randomUUID(),
    captures: [{ values: [40, 180, 2200, 3500], source: 'auto', at: 1000 }],
    editsDelta: 3
  };
  assert.equal((await request(syncCmd, { cookie: cookie1, ip: '10.0.0.2' })).status, 200);
  await request(syncCmd, { cookie: cookie1, ip: '10.0.0.2' });
  const resumed = await request(undefined, { cookie: cookie1, ip: '10.0.0.2' });
  assert.equal(resumed.body.capturesCount, 1);

  // Cookie alterada es rechazada
  const forged = cookie1.slice(0, -1) + (cookie1.endsWith('0') ? '1' : '0');
  assert.equal((await request(undefined, { cookie: forged })).status, 401);

  // Completar las 5 actividades con botón único
  let lastRes;
  for (let i = 0; i < 5; i++) {
    lastRes = await request(
      {
        action: 'complete',
        task: i,
        requestId: randomUUID(),
        calculatorValues: tasks[i].expectedConfig,
        answers: tasks[i].expectedAnswers
      },
      { cookie: cookie1, ip: '10.0.0.2' }
    );
    assert.equal(lastRes.status, 200);
  }
  assert.equal(lastRes.body.status, 'completed');
  assert.equal(lastRes.body.report.correct, 5);
  assert.equal(lastRes.body.anonymousComparison.previousStats, null);

  // Segundo participante real entra, abandona y obtiene comparación anónima sin token admin
  const real2 = await request({ action: 'start', consent: true }, { ip: '10.0.0.3' });
  const cookie2 = real2.headers['Set-Cookie'].split(';')[0];
  const abandoned = await request({ action: 'abandon', requestId: randomUUID() }, { cookie: cookie2, ip: '10.0.0.3' });
  assert.equal(abandoned.status, 200);
  assert.equal(abandoned.body.report.status, 'incomplete');
  assert.equal(abandoned.body.anonymousComparison.previousStats.n, 1);
  assert.equal(abandoned.body.anonymousComparison.technicalExcluded, 1);
  assert(!JSON.stringify(abandoned.body.anonymousComparison).includes(real1.body.id));

  // Admin ve todas las sesiones reales detalladas y técnicas excluidas
  const adminReport = await request(undefined, { admin: true, query: { report: 'all' } });
  assert.equal(adminReport.status, 200);
  assert.equal(adminReport.body.sessions.length, 2);
  assert.equal(adminReport.body.technicalExcluded, 1);
  assert(!JSON.stringify(adminReport.body).includes('token_hash'));
});

test('API: límite de tasa previene creación abusiva de sesiones reales', async () => {
  rows.clear();
  resetRateLimits();
  for (let i = 0; i < 12; i++) {
    const res = await request({ action: 'start', consent: true }, { ip: '10.9.9.9' });
    assert.equal(res.status, 201);
  }
  const blocked = await request({ action: 'start', consent: true }, { ip: '10.9.9.9' });
  assert.equal(blocked.status, 429);
});
