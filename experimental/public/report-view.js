export const minutes = (ms) => (ms === null || ms === undefined ? '—' : (ms / 60000).toFixed(2));

const labels = {
  active: 'En curso',
  completed: 'Completa',
  incomplete: 'Incompleta',
  met: 'Cumple',
  not_met: 'No cumple',
  pending: 'Pendiente'
};

export function table(headers, rows) {
  const wrap = document.createElement('div');
  wrap.className = 'table-scroll';
  const t = document.createElement('table');
  const head = t.createTHead().insertRow();
  headers.forEach((v) => {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = v;
    head.append(th);
  });
  const b = t.createTBody();
  rows.forEach((row) => {
    const tr = b.insertRow();
    row.forEach((v) => {
      tr.insertCell().textContent = String(v ?? '—');
    });
  });
  wrap.append(t);
  return wrap;
}

function kpiGrid(items) {
  const grid = document.createElement('div');
  grid.className = 'reg-kpi-grid';
  items.forEach(([label, value, sub]) => {
    const card = document.createElement('div');
    card.className = 'reg-kpi-card';
    const l = document.createElement('span');
    l.className = 'reg-kpi-card__label';
    l.textContent = label;
    const v = document.createElement('span');
    v.className = 'reg-kpi-card__value';
    v.textContent = value;
    const s = document.createElement('span');
    s.className = 'reg-kpi-card__sub';
    s.textContent = sub;
    card.append(l, v, s);
    grid.append(card);
  });
  return grid;
}

function formatBool(v) {
  if (v === null || v === undefined) return '—';
  return v ? 'Correcta' : 'Incorrecta';
}

export function individual(root, r) {
  root.replaceChildren();

  const kpis = kpiGrid([
    ['Aciertos totales', `${r.accuracy}%`, `${r.correct} de 5 actividades`],
    [
      'Config. en calculadora',
      r.configCorrectCount === null ? '—' : `${r.configCorrectCount}/5`,
      'Parámetros correctos'
    ],
    [
      'Decisiones',
      r.decisionCorrectCount === null ? '—' : `${r.decisionCorrectCount}/5`,
      'Respuestas e interpretación'
    ],
    [
      'Duración',
      `${minutes(r.durationMs)} min`,
      r.durationEstimated ? 'Estimada al último contacto' : `Estado: ${labels[r.status]}`
    ]
  ]);

  const meta = document.createElement('p');
  meta.className = 'report-meta';
  meta.textContent = `Sesión ${r.id} · ${r.version} · ${
    r.kind === 'technical' ? 'PRUEBA TÉCNICA — excluida del comparativo' : 'Participación real'
  } · Completadas: ${r.completed}/5 · Asistencia declarada: ${r.assistance ? 'Sí' : 'No'} · Hipótesis: ${
    labels[r.hypothesis]
  }`;

  const hypothesis = document.createElement('p');
  hypothesis.className = 'field-hint';
  hypothesis.textContent = r.hypothesisDefinition;

  const detailTable = table(
    [
      'Actividad',
      'Completada',
      'Configuración',
      'Decisión',
      'Global',
      'Escenarios',
      'Minutos',
      'Tu registro',
      'Esperado'
    ],
    r.tasks.map((t) => [
      `${t.task}. ${t.title || ''}`.trim(),
      t.completed ? 'Sí' : 'No',
      formatBool(t.configCorrect),
      formatBool(t.decisionCorrect),
      t.completed ? (t.correct ? 'Correcta' : 'Incorrecta') : 'No completada',
      t.capturesCount ?? t.captures?.length ?? 0,
      minutes(t.durationMs),
      `${t.formattedConfig || 'Sin configuración'} | Resp: ${(t.formattedAnswers || []).join(' · ') || 'Sin respuesta'}`,
      t.expected
        ? `${t.formattedExpectedConfig || ''} | Resp: ${t.expected.join(' · ')}`
        : '—'
    ])
  );

  root.append(kpis, meta, hypothesis, detailTable);
}

export function anonymousComparisonView(root, data, currentReport) {
  root.replaceChildren();
  if (!data) {
    const p = document.createElement('p');
    p.textContent = 'No fue posible cargar la comparación anónima en este momento.';
    root.append(p);
    return;
  }

  if (!data.previousStats) {
    const box = document.createElement('div');
    box.className = 'empty-state';
    const title = document.createElement('h3');
    title.className = 'empty-state__title';
    title.textContent = 'Aún no hay sesiones reales anteriores para comparar';
    const text = document.createElement('p');
    text.className = 'empty-state__text';
    text.textContent =
      currentReport?.kind === 'technical'
        ? 'Esta sesión fue una prueba técnica (excluida). Cuando existan sesiones reales anteriores en Supabase aparecerán aquí de forma anónima.'
        : 'Tu sesión quedó registrada. Cuando haya sesiones reales previas o adicionales aparecerá aquí el comparativo anónimo.';
    box.append(title, text);
    root.append(box);
    return;
  }

  const prev = data.previousStats;
  const kpis = kpiGrid([
    ['Sesiones previas', `${prev.n}`, `${prev.completedCount} completas · ${prev.incompleteCount} incompletas`],
    ['Tu exactitud vs. promedio', `${currentReport.accuracy}%`, `Promedio anterior: ${prev.meanAccuracy.toFixed(1)}%`],
    ['Tu tiempo vs. promedio', `${minutes(currentReport.durationMs)} min`, `Promedio anterior: ${minutes(prev.meanDurationMs)} min`],
    ['Cumplen hipótesis', `${prev.metCount}/${prev.n}`, `${data.technicalExcluded} prueba(s) técnica(s) excluida(s)`]
  ]);

  const listTable = table(
    ['Sesión anónima', 'Versión', 'Estado', 'Aciertos %', 'Completadas', 'Minutos', 'Hipótesis'],
    data.anonymousSessions.map((s) => [
      s.alias,
      s.version,
      labels[s.status],
      `${s.accuracy}%`,
      `${s.completed}/5`,
      minutes(s.durationMs) + (s.durationEstimated ? '*' : ''),
      labels[s.hypothesis]
    ])
  );

  const note = document.createElement('p');
  note.className = 'field-hint';
  note.textContent =
    '* Datos reales anónimos de sesiones anteriores en Supabase. Se incluyen sesiones incompletas y resultados no aprobatorios; las pruebas técnicas están excluidas.';

  root.append(kpis, listTable, note);
}

export function comparative(root, data) {
  root.replaceChildren();

  const summary = document.createElement('p');
  summary.className = 'report-meta';
  summary.textContent = `Fuente: ${data.source}. Sesiones reales: ${data.sessions.length}. Pruebas técnicas excluidas: ${data.technicalExcluded}. ${
    data.sessions.length ? '' : 'Sin datos reales: aún no se puede evaluar la hipótesis.'
  }`;

  const versionTable = table(
    ['Versión', 'N reales', 'Aciertos promedio %', 'Tiempo medio min', 'Cumplen', 'Pendientes', 'Incompletas'],
    data.versions.map((v) => [
      v.version,
      v.n,
      v.meanAccuracy.toFixed(2),
      minutes(v.meanDurationMs),
      v.met,
      v.pending,
      v.incomplete
    ])
  );

  const sessionTable = table(
    [
      'Sesión anónima',
      'Versión',
      'Estado',
      'Aciertos %',
      'Config',
      'Decisión',
      'Completadas',
      'Escenarios',
      'Minutos',
      'Intentos',
      'Asistencia',
      'Hipótesis'
    ],
    data.sessions.map((s) => [
      s.id,
      s.version,
      labels[s.status],
      s.accuracy,
      s.configCorrectCount === null ? '—' : `${s.configCorrectCount}/5`,
      s.decisionCorrectCount === null ? '—' : `${s.decisionCorrectCount}/5`,
      s.completed,
      s.capturesTotal ?? '—',
      minutes(s.durationMs) + (s.durationEstimated ? '*' : ''),
      s.attempts,
      s.assistance ? 'Sí' : 'No',
      labels[s.hypothesis]
    ])
  );

  const note = document.createElement('p');
  note.className = 'field-hint';
  note.textContent =
    '* Duración hasta el último contacto, no una hora de salida observada. Inactividad de más de 2 minutos se muestra como incompleta provisional. Promedios incluyen todas las sesiones reales, incluso incompletas, incorrectas y en curso.';

  root.append(summary, versionTable, sessionTable, note);

  data.sessions.forEach((s) => {
    const d = document.createElement('details');
    d.className = 'record-details';
    const sum = document.createElement('summary');
    sum.textContent = `Detalle completo · ${s.id} (${s.version} · ${labels[s.status]})`;
    const section = document.createElement('div');
    section.className = 'record-details__content';
    individual(section, s);

    s.tasks.forEach((t) => {
      if (t.captures?.length) {
        const capTitle = document.createElement('p');
        capTitle.className = 'sub-label';
        capTitle.style.marginTop = '0.9rem';
        capTitle.textContent = `Actividad ${t.task} — Escenarios capturados automáticamente (${t.captures.length})`;
        const capTable = table(
          ['#', 'Invitados', 'Comida', 'Decoración', 'Lugar', 'Total', 'Origen'],
          t.captures.map((c, idx) => [
            idx + 1,
            c.values[0],
            c.values[1],
            c.values[2],
            c.values[3],
            c.total ?? c.values[0] * c.values[1] + c.values[2] + c.values[3],
            c.source || 'auto'
          ])
        );
        section.append(capTitle, capTable);
      }
    });

    d.append(sum, section);
    root.append(d);
  });
}
