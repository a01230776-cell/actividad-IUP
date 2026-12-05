import {
  VERSION,
  tasks,
  publicTask,
  validateAnswers,
  gradeTask,
  formatAnswer,
  formatConfig
} from './tasks.js';

export function initial(kind, now) {
  return {
    version: VERSION,
    kind,
    consent: VERSION,
    status: 'active',
    startedAt: now,
    lastSeenAt: now,
    endedAt: null,
    assistance: false,
    index: 0,
    revision: 0,
    receipts: [],
    tasks: tasks.map((_, i) => ({
      startedAt: i === 0 ? now : null,
      endedAt: null,
      captures: [],
      editsCount: 0,
      attempts: [],
      draft: null,
      completed: false
    }))
  };
}

export function fail(message, status = 400) {
  const e = new Error(message);
  e.status = status;
  throw e;
}

export function validValues(v) {
  return (
    Array.isArray(v) &&
    v.length === 4 &&
    v.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 10000000) &&
    Number.isInteger(v[0]) &&
    v[0] <= 100000
  );
}

function validDraftValues(v) {
  return (
    Array.isArray(v) &&
    v.length === 4 &&
    v.every(
      (x, idx) =>
        x === null ||
        (typeof x === 'number' &&
          Number.isFinite(x) &&
          x >= 0 &&
          x <= 10000000 &&
          (idx !== 0 || (Number.isInteger(x) && x <= 100000)))
    )
  );
}

function validDraftAnswers(taskIndex, answers) {
  const maxLen = tasks[taskIndex]?.questions?.length ?? 5;
  if (!Array.isArray(answers) || answers.length > maxLen) return false;
  return answers.every(
    (v) =>
      v === null ||
      (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e12) ||
      (typeof v === 'string' && v.length <= 120)
  );
}

function sameValues(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === 4 && b.length === 4 && a.every((v, i) => v === b[i]);
}

function appendCaptures(t, rawCaptures, fallbackNow) {
  if (rawCaptures === undefined) return;
  if (!Array.isArray(rawCaptures) || rawCaptures.length > 40) fail('Lote de escenarios inválido.');
  const allowedSources = new Set(['auto', 'preset', 'reset', 'submit']);
  for (const item of rawCaptures) {
    if (!item || typeof item !== 'object' || !validValues(item.values)) {
      fail('Escenario automático con parámetros inválidos.');
    }
    const source = typeof item.source === 'string' && allowedSources.has(item.source) ? item.source : 'auto';
    const at = typeof item.at === 'number' && Number.isFinite(item.at) && item.at >= 0 ? item.at : fallbackNow;
    const prev = t.captures.at(-1);
    if (prev && sameValues(prev.values, item.values)) continue;
    const [g, f, d, v] = item.values;
    const entry = { values: [g, f, d, v], total: g * f + d + v, source, at };
    if (t.captures.length < 80) {
      t.captures.push(entry);
    } else {
      t.captures[t.captures.length - 1] = entry;
    }
  }
}

function addEdits(t, editsDelta) {
  if (editsDelta === undefined) return;
  if (!Number.isInteger(editsDelta) || editsDelta < 0 || editsDelta > 500) {
    fail('Conteo de cambios inválido.');
  }
  t.editsCount = (t.editsCount || 0) + editsDelta;
}

function validateAndApplyDraft(s, t, draft) {
  if (!draft) return;
  if (typeof draft !== 'object' || Array.isArray(draft)) fail('Borrador inválido.');
  if (draft.values !== undefined && !validDraftValues(draft.values)) fail('Valores de borrador inválidos.');
  if (draft.answers !== undefined && !validDraftAnswers(s.index, draft.answers)) fail('Respuestas de borrador inválidas.');
  t.draft = {
    values: draft.values ?? t.draft?.values ?? [null, null, null, null],
    answers: draft.answers ?? t.draft?.answers ?? []
  };
}

export function transition(old, cmd, now) {
  const s = structuredClone(old);
  if (typeof cmd.requestId !== 'string' || !/^[0-9a-f-]{36}$/i.test(cmd.requestId)) {
    fail('Identificador de operación inválido.');
  }
  if (s.receipts.includes(cmd.requestId)) return s;
  if (s.status !== 'active') fail('La sesión ya terminó.', 409);

  const t = s.tasks[s.index];
  if (['sync', 'complete', 'heartbeat'].includes(cmd.action) && cmd.task !== s.index) {
    fail('La actividad cambió. Recarga para recuperar el estado.', 409);
  }

  if (cmd.action === 'sync' || cmd.action === 'heartbeat') {
    appendCaptures(t, cmd.captures, now);
    addEdits(t, cmd.editsDelta);
    validateAndApplyDraft(s, t, cmd.draft);
  } else if (cmd.action === 'complete') {
    appendCaptures(t, cmd.captures, now);
    addEdits(t, cmd.editsDelta);
    if (!validValues(cmd.calculatorValues)) {
      fail('Verifica los cuatro valores de la calculadora (invitados enteros y costos no negativos).');
    }
    if (!validateAnswers(s.index, cmd.answers)) {
      fail('Responde todas las preguntas de la actividad antes de continuar.');
    }
    if (t.attempts.length >= 100) fail('Límite de intentos alcanzado.');

    appendCaptures(t, [{ values: cmd.calculatorValues, source: 'submit', at: now }], now);
    const grading = gradeTask(s.index, cmd.calculatorValues, cmd.answers);
    t.attempts.push({
      calculatorValues: [...cmd.calculatorValues],
      answers: [...cmd.answers],
      ...grading,
      at: now
    });
    t.draft = { values: [...cmd.calculatorValues], answers: [...cmd.answers] };
    t.completed = true;
    t.endedAt = now;

    if (s.index === tasks.length - 1) {
      s.status = 'completed';
      s.endedAt = now;
    } else {
      s.index++;
      s.tasks[s.index].startedAt = now;
    }
  } else if (cmd.action === 'abandon') {
    if (cmd.captures !== undefined) appendCaptures(t, cmd.captures, now);
    if (cmd.editsDelta !== undefined) addEdits(t, cmd.editsDelta);
    if (cmd.draft !== undefined) validateAndApplyDraft(s, t, cmd.draft);
    s.status = 'incomplete';
    s.endedAt = now;
    t.endedAt = now;
  } else if (cmd.action === 'assist') {
    s.assistance = true;
  } else {
    fail('Operación no permitida.');
  }

  s.lastSeenAt = now;
  s.revision++;
  s.receipts.push(cmd.requestId);
  // Límite acotado: los reintentos recientes siguen siendo idempotentes.
  s.receipts = s.receipts.slice(-1000);
  return s;
}

export function report(id, s, now = Date.now()) {
  const stale = s.status === 'active' && now - s.lastSeenAt > 120000;
  const status = stale ? 'incomplete' : s.status;
  const end = s.endedAt ?? s.lastSeenAt;
  const durationMs = Math.max(0, end - s.startedAt);
  const isV10 = s.version === 'v1.0';

  const detail = s.tasks.map((t, i) => {
    const last = t.attempts.at(-1) || null;
    const correct = t.completed && !!last?.correct;
    const configCorrect = isV10 ? null : t.completed && !!last?.configCorrect;
    const decisionCorrect = isV10 ? null : t.completed && !!last?.decisionCorrect;
    const taskMeta = tasks[i];
    return {
      task: i + 1,
      title: taskMeta?.shortTitle || `Actividad ${i + 1}`,
      completed: t.completed,
      correct,
      configCorrect,
      decisionCorrect,
      attempts: t.attempts.length,
      editsCount: t.editsCount ?? t.captures.length,
      capturesCount: t.captures.length,
      durationMs: t.startedAt === null ? null : Math.max(0, (t.endedAt ?? end) - t.startedAt),
      calculatorValues: last?.calculatorValues ?? null,
      formattedConfig: last?.calculatorValues ? formatConfig(last.calculatorValues) : 'Sin configuración',
      expectedConfig: taskMeta?.expectedConfig ?? null,
      formattedExpectedConfig: taskMeta?.expectedConfig ? formatConfig(taskMeta.expectedConfig) : null,
      answers: last?.answers ?? [],
      formattedAnswers: isV10
        ? (last?.answers ?? []).map(String)
        : (last?.answers ?? []).map((v, j) => formatAnswer(i, j, v)),
      expected: isV10
        ? null
        : (taskMeta?.expectedAnswers ?? []).map((v, j) => formatAnswer(i, j, v)),
      responses: t.attempts,
      captures: t.captures,
      draft: t.draft
    };
  });

  const correct = detail.filter((t) => t.correct).length;
  const configCorrectCount = isV10 ? null : detail.filter((t) => t.configCorrect).length;
  const decisionCorrectCount = isV10 ? null : detail.filter((t) => t.decisionCorrect).length;

  return {
    hypothesisDefinition:
      'Al menos 4 de 5 actividades correctas (configuración en calculadora y decisión correctas), sin asistencia declarada, en una sesión completa de 10 a 15 minutos.',
    id,
    version: s.version,
    kind: s.kind,
    status,
    startedAt: s.startedAt,
    lastSeenAt: s.lastSeenAt,
    durationMs,
    durationEstimated: !s.endedAt,
    assistance: s.assistance,
    completed: detail.filter((t) => t.completed).length,
    correct,
    configCorrectCount,
    decisionCorrectCount,
    accuracy: (correct / tasks.length) * 100,
    attempts: detail.reduce((n, t) => n + t.attempts, 0),
    capturesTotal: detail.reduce((n, t) => n + t.capturesCount, 0),
    editsTotal: detail.reduce((n, t) => n + t.editsCount, 0),
    hypothesis:
      status === 'active'
        ? 'pending'
        : s.status === 'completed' &&
          correct >= 4 &&
          !s.assistance &&
          durationMs >= 600000 &&
          durationMs <= 900000
        ? 'met'
        : 'not_met',
    tasks: detail
  };
}

export function participant(id, s, anonymousComparison = null) {
  if (s.status !== 'active') {
    return {
      id,
      status: s.status,
      report: report(id, s),
      ...(anonymousComparison ? { anonymousComparison } : {})
    };
  }
  const t = s.tasks[s.index];
  return {
    id,
    status: s.status,
    kind: s.kind,
    version: s.version,
    totalTasks: tasks.length,
    index: s.index,
    revision: s.revision,
    startedAt: s.startedAt,
    assistance: s.assistance,
    task: publicTask(s.index),
    tasksSummary: tasks.map((item, i) => ({ index: i, shortTitle: item.shortTitle })),
    capturesCount: t.captures.length,
    editsCount: t.editsCount || 0,
    draft: t.draft
  };
}

function summarizeVersions(sessions) {
  return [...new Set(sessions.map((s) => s.version))].map((version) => {
    const list = sessions.filter((s) => s.version === version);
    return {
      version,
      n: list.length,
      meanAccuracy: list.reduce((a, s) => a + s.accuracy, 0) / list.length,
      meanDurationMs: list.reduce((a, s) => a + s.durationMs, 0) / list.length,
      met: list.filter((s) => s.hypothesis === 'met').length,
      pending: list.filter((s) => s.hypothesis === 'pending').length,
      incomplete: list.filter((s) => s.status === 'incomplete').length
    };
  });
}

export function publicComparison(rows, currentId, now = Date.now()) {
  const realSessions = rows.filter((r) => r.state?.kind === 'real').map((r) => report(r.id, r.state, now));
  const previous = realSessions.filter((s) => s.id !== currentId);
  const technicalExcluded = rows.filter((r) => r.state?.kind === 'technical').length;

  const previousStats = previous.length
    ? {
        n: previous.length,
        completedCount: previous.filter((s) => s.status === 'completed').length,
        incompleteCount: previous.filter((s) => s.status === 'incomplete').length,
        meanAccuracy: previous.reduce((a, s) => a + s.accuracy, 0) / previous.length,
        meanDurationMs: previous.reduce((a, s) => a + s.durationMs, 0) / previous.length,
        metCount: previous.filter((s) => s.hypothesis === 'met').length
      }
    : null;

  const anonymousSessions = previous.map((s, idx) => ({
    alias: `Participante #${idx + 1}`,
    version: s.version,
    status: s.status,
    accuracy: s.accuracy,
    completed: s.completed,
    durationMs: s.durationMs,
    durationEstimated: s.durationEstimated,
    hypothesis: s.hypothesis
  }));

  return {
    source: 'Supabase',
    generatedAt: now,
    previousStats,
    versions: summarizeVersions(realSessions),
    anonymousSessions,
    technicalExcluded
  };
}

export function comparison(rows, now = Date.now()) {
  const sessions = rows.filter((r) => r.state?.kind === 'real').map((r) => report(r.id, r.state, now));
  return {
    source: 'Supabase',
    generatedAt: now,
    sessions,
    versions: summarizeVersions(sessions),
    technicalExcluded: rows.filter((r) => r.state?.kind === 'technical').length
  };
}
