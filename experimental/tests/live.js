// Ejecutar SOLO después de configurar el proyecto dedicado en Supabase. Crea dos sesiones TÉCNICAS.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { tasks } from '../server/tasks.js';

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
if (!process.env.ADMIN_TOKEN) {
  throw Error('Configura ADMIN_TOKEN en .env.local; no lo escribas en código.');
}

let cookie = '';

async function call(body, admin = false) {
  const r = await fetch(base + (body ? '/api/study' : '/api/study?report=all'), {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(admin ? { Authorization: `Bearer ${process.env.ADMIN_TOKEN}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const c = r.headers.get('set-cookie');
  if (c) cookie = c.split(';')[0];
  const data = await r.json();
  assert(r.ok, `HTTP ${r.status}: ${data.error}`);
  return data;
}

const first = await call({ action: 'start', kind: 'technical', consent: true }, true);
assert.equal(first.kind, 'technical');

for (let task = 0; task < 5; task++) {
  await call({
    action: 'sync',
    task,
    requestId: randomUUID(),
    captures: [{ values: [40 + task, 180, 2200, 3500], source: 'auto', at: Date.now() }],
    editsDelta: 2
  });
  const result = await call({
    action: 'complete',
    task,
    requestId: randomUUID(),
    calculatorValues: tasks[task].expectedConfig,
    answers: tasks[task].expectedAnswers
  });
  if (task === 4) {
    assert.equal(result.report.correct, 5);
    assert.equal(result.report.kind, 'technical');
    assert.equal(result.report.hypothesis, 'not_met');
  }
}

cookie = '';
const second = await call({ action: 'start', kind: 'technical', consent: true }, true);
const incomplete = await call({ action: 'abandon', requestId: randomUUID() });
assert.equal(incomplete.report.status, 'incomplete');

const comparison = await call(undefined, true);
assert(!comparison.sessions.some((s) => [first.id, second.id].includes(s.id)));
console.log('PASS: guardado y lectura real de dos sesiones técnicas en Supabase, cierre completo/incompleto y exclusión de reportes.');
