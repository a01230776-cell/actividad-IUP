import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { initial, transition, participant, report, comparison, publicComparison } from '../server/model.js';
import { tasks, gradeConfig, gradeDecision, gradeTask } from '../server/tasks.js';

const scope = { module: { exports: {} } };
vm.runInNewContext(readFileSync('public/eventCalculator.js', 'utf8'), scope);
const calc = scope.module.exports;

const originalScope = { module: { exports: {} } };
vm.runInNewContext(readFileSync('../eventCalculator.js', 'utf8'), originalScope);
const original = originalScope.module.exports;

function command(s, action, extra = {}, now = 0) {
  return transition(s, { action, requestId: randomUUID(), task: s.index, ...extra }, now);
}

function complete({ end = 720000, assistance = false, wrongConfigCount = 0, wrongDecisionCount = 0, kind = 'technical' } = {}) {
  let s = initial(kind, 0);
  for (let i = 0; i < 5; i++) {
    const startAt = (i * end) / 5;
    s = command(
      s,
      'sync',
      {
        captures: [{ values: [40 + i, 180, 2200, 3500], source: 'auto', at: startAt + 1000 }],
        editsDelta: 3
      },
      startAt + 1000
    );
    const cfg = i < wrongConfigCount ? [1, 1, 1, 1] : tasks[i].expectedConfig;
    const ans =
      i < wrongDecisionCount
        ? tasks[i].questions.map((q) => (q.type === 'number' ? 0 : q.options[0].value))
        : tasks[i].expectedAnswers;
    s = command(
      s,
      'complete',
      { calculatorValues: cfg, answers: ans, captures: [{ values: cfg, source: 'submit', at: ((i + 1) * end) / 5 }] },
      ((i + 1) * end) / 5
    );
  }
  s.assistance = assistance;
  return s;
}

test('fórmula y desglose idénticos al original: ceros y decimales', () => {
  for (const v of [
    [40, 180, 2200, 3500],
    [120, 320, 8500, 15000],
    [80, 237.5, 4000, 7000],
    [0, 0, 0, 0],
    [1, 0.1, 0.2, 0.3]
  ]) {
    assert.equal(JSON.stringify(calc.calcularDesgloseEvento(...v)), JSON.stringify(original.calcularDesgloseEvento(...v)));
  }
});

test('cálculos de los escenarios de las cinco actividades v1.1', () => {
  const cases = [
    [[40, 180, 2200, 3500], 12900],
    [[50, 180, 2200, 3500], 14700],
    [[40, 210, 2200, 3500], 14100],
    [[120, 320, 8500, 15000], 61900],
    [[100, 320, 8500, 12000], 52500],
    [[60, 250, 4000, 6000], 25000],
    [[85, 250, 4000, 6000], 31250],
    [[45, 250, 4000, 6000], 21250],
    [[80, 300, 4000, 7000], 35000],
    [[80, 237.5, 4000, 7000], 30000],
    [[90, 280, 5000, 8000], 38200],
    [[90, 310, 3500, 6000], 37400],
    [[130, 280, 5000, 8000], 49400],
    [[130, 310, 3500, 6000], 49800]
  ];
  for (const [v, total] of cases) assert.equal(calc.calcularEvento(...v), total);
});

test('evaluación dual: requiere tanto configuración en calculadora como decisión correcta', () => {
  tasks.forEach((t, i) => {
    const bothOk = gradeTask(i, t.expectedConfig, t.expectedAnswers);
    assert.deepEqual(bothOk, { configCorrect: true, decisionCorrect: true, correct: true });

    const wrongConfig = gradeTask(i, [1, 1, 1, 1], t.expectedAnswers);
    assert.equal(wrongConfig.configCorrect, false);
    assert.equal(wrongConfig.decisionCorrect, true);
    assert.equal(wrongConfig.correct, false);

    const wrongDecision = gradeTask(
      i,
      t.expectedConfig,
      t.questions.map((q) => (q.type === 'number' ? 0 : 'invalid_wrong_choice'))
    );
    assert.equal(wrongDecision.configCorrect, true);
    assert.equal(wrongDecision.decisionCorrect, false);
    assert.equal(wrongDecision.correct, false);

    assert.equal(gradeConfig(i, [40.5, 210, 2200, 3500]), false);
    assert.equal(gradeDecision(i, []), false);
  });
});

test('hipótesis y límites inclusivos de tiempo', () => {
  for (const end of [600000, 720000, 900000]) {
    assert.equal(report('x', complete({ end })).hypothesis, 'met');
  }
  for (const opts of [{ end: 599999 }, { end: 900001 }, { wrongConfigCount: 2 }, { wrongDecisionCount: 2 }, { assistance: true }]) {
    assert.equal(report('x', complete(opts)).hypothesis, 'not_met');
  }
  assert.equal(report('x', complete({ wrongConfigCount: 1 })).accuracy, 80);
  assert.equal(report('x', complete({ wrongConfigCount: 1 })).configCorrectCount, 4);
  assert.equal(report('x', complete({ wrongConfigCount: 1 })).decisionCorrectCount, 5);
});

test('sin respuestas esperadas ni hipótesis durante sesión activa', () => {
  const p = JSON.stringify(participant('x', initial('real', 0)));
  for (const key of ['expected', 'correct', 'configCorrect', 'decisionCorrect', 'hypothesis']) {
    assert(!p.includes(key), `Contiene clave prohibida: ${key}`);
  }
});

test('idempotencia, deduplicación de capturas automáticas y límite sin bloqueo', () => {
  let s = initial('technical', 0);
  const cmd = {
    action: 'sync',
    task: 0,
    requestId: randomUUID(),
    captures: [
      { values: [40, 180, 2200, 3500], source: 'auto', at: 10 },
      { values: [40, 180, 2200, 3500], source: 'auto', at: 15 }
    ],
    editsDelta: 2
  };
  s = transition(s, cmd, 20);
  assert.equal(s.tasks[0].captures.length, 1);
  assert.equal(s.tasks[0].editsCount, 2);
  assert.deepEqual(transition(s, cmd, 30), s);

  // Más de 80 escenarios distintos en captura automática no bloquea al usuario
  for (let batch = 0; batch < 3; batch++) {
    const captures = Array.from({ length: 35 }, (_, k) => ({
      values: [10 + batch * 35 + k, 180, 2200, 3500],
      source: 'auto',
      at: 100 + k
    }));
    s = command(s, 'sync', { captures }, 100 + batch);
  }
  assert.equal(s.tasks[0].captures.length, 80);
  assert.throws(() => command(s, 'complete', { calculatorValues: [-1, 1, 2, 3], answers: tasks[0].expectedAnswers }));
});

test('abandono conserva capturas automáticas e inactividad marca duración estimada', () => {
  let s = initial('technical', 0);
  s = command(s, 'sync', { captures: [{ values: [40, 180, 2200, 3500], source: 'auto', at: 10000 }] }, 10000);
  assert.equal(report('x', s, 140000).status, 'incomplete');
  assert.equal(report('x', s, 140000).durationMs, 10000);
  s = command(s, 'abandon', { draft: { values: [40, 180, 2200, 3500], answers: [12900, null, null] } }, 20000);
  assert.equal(report('x', s).hypothesis, 'not_met');
  assert.equal(s.tasks[0].captures.length, 1);
  assert.throws(() => command(s, 'assist'));
});

test('comparación anónima y comparativo admin excluyen técnicas y conservan desfavorables', () => {
  assert.deepEqual(comparison([]).sessions, []);
  const rows = [
    { id: 'tech-1', state: complete({ kind: 'technical' }) },
    { id: 'real-prev-1', state: complete({ kind: 'real', wrongDecisionCount: 4 }) },
    { id: 'real-curr-2', state: complete({ kind: 'real', end: 700000 }) }
  ];

  const adminComp = comparison(rows, 720001);
  assert.equal(adminComp.sessions.length, 2);
  assert.equal(adminComp.technicalExcluded, 1);

  const anonComp = publicComparison(rows, 'real-curr-2', 720001);
  assert.equal(anonComp.previousStats.n, 1);
  assert.equal(anonComp.previousStats.meanAccuracy, 20);
  assert.equal(anonComp.technicalExcluded, 1);
  assert.equal(anonComp.anonymousSessions.length, 1);
  assert.equal(anonComp.anonymousSessions[0].alias, 'Participante #1');
  const anonJson = JSON.stringify(anonComp);
  assert(!anonJson.includes('real-prev-1'));
  assert(!anonJson.includes('tech-1'));
  assert(!anonJson.includes('captures'));
});

test('rechaza actividad fuera de secuencia', () => {
  assert.throws(() => transition(initial('technical', 0), { action: 'sync', task: 4, requestId: randomUUID() }, 0));
});

test('todas las rutas locales de HTML existen', () => {
  for (const dir of ['..', 'public']) {
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.html'))) {
      for (const [, url] of readFileSync(`${dir}/${file}`, 'utf8').matchAll(/(?:href|src)="([^"]+)"/g)) {
        if (/^(https?:|#)/.test(url)) continue;
        assert(existsSync(url.startsWith('/') ? `public${url}` : `${dir}/${url}`), `${file}: ${url}`);
      }
    }
  }
});

test('sin secretos, almacenamiento local ni clave de respuestas en recursos públicos', () => {
  for (const file of readdirSync('public').filter((f) => /\.(js|html)$/.test(f))) {
    const text = readFileSync(`public/${file}`, 'utf8');
    for (const forbidden of ['localStorage', 'SUPABASE_SECRET_KEY', 'service_role', 'expectedAnswers', 'expectedConfig']) {
      assert(!text.includes(forbidden), `${file}: ${forbidden}`);
    }
  }
});
