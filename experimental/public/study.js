import { individual, anonymousComparisonView } from './report-view.js';

const $ = (id) => document.getElementById(id);

let current = null;
let busy = false;
let calculator = null;
let lastOperation = null;
let pendingCaptures = [];
let lastCapturedSignature = '';
let editsDelta = 0;
let autoCaptureTimer = null;

function setStatus(text, isError = false) {
  const banner = $('status-banner');
  const el = $('status');
  el.textContent = text || '';
  el.classList.toggle('is-error', Boolean(isError));
  banner.hidden = !text && $('retry').hidden;
}

function setSyncState(text) {
  const el = $('sync-indicator');
  if (el) el.textContent = text;
}

function sameValues(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === 4 && b.length === 4 && a.every((v, i) => v === b[i]);
}

function queueCapture(values, source = 'auto') {
  if (!Array.isArray(values) || values.length !== 4) return;
  if (values.some((v) => typeof v !== 'number' || !Number.isFinite(v))) return;
  const sig = JSON.stringify(values);
  if (sig === lastCapturedSignature) return;
  lastCapturedSignature = sig;
  pendingCaptures.push({ values: [...values], source, at: Date.now() });
}

function flushDebounceCapture() {
  if (autoCaptureTimer) {
    clearTimeout(autoCaptureTimer);
    autoCaptureTimer = null;
  }
}

function readAnswers() {
  if (!current?.task?.questions) return [];
  return current.task.questions.map((q, i) => {
    if (q.type === 'number') {
      const input = $(`answer-${i}`);
      if (!input || input.value.trim() === '') return null;
      const num = Number(input.value);
      return Number.isFinite(num) ? num : null;
    }
    const checked = document.querySelector(`input[name="answer-${i}"]:checked`);
    return checked ? checked.value : null;
  });
}

function renderProgress(data) {
  const total = data.totalTasks || 5;
  const pct = Math.round(((data.index + 1) / total) * 100);
  $('progress-label').textContent = `Actividad ${data.index + 1} de ${total}`;
  $('progress-pct').textContent = `${pct}%`;
  $('progress-fill').style.width = `${pct}%`;

  const steps = (data.tasksSummary || []).map((item, idx) => {
    const li = document.createElement('li');
    li.className = 'progress-step';
    if (idx < data.index) li.classList.add('is-done');
    else if (idx === data.index) li.classList.add('is-current');
    li.textContent = `${idx + 1}. ${item.shortTitle}`;
    return li;
  });
  $('progress-steps').replaceChildren(...steps);
}

function renderQuestions(task, savedAnswers = []) {
  const container = $('answer-fields');
  const nodes = task.questions.map((q, i) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'decision-question';

    if (q.type === 'number') {
      const label = document.createElement('label');
      label.className = 'field-label';
      label.htmlFor = `answer-${i}`;
      label.textContent = q.label;

      const wrap = document.createElement('div');
      wrap.className = 'input-wrap';
      const prefix = document.createElement('span');
      prefix.className = 'input-prefix';
      prefix.textContent = '$';

      const input = document.createElement('input');
      input.id = `answer-${i}`;
      input.type = 'number';
      input.min = '0';
      input.step = q.step || '0.01';
      input.placeholder = q.placeholder || '';
      input.className = 'field-input field-input--prefixed';
      if (savedAnswers[i] !== null && savedAnswers[i] !== undefined) {
        input.value = String(savedAnswers[i]);
      }

      wrap.append(prefix, input);
      wrapper.append(label, wrap);
      return wrapper;
    }

    const fieldset = document.createElement('fieldset');
    fieldset.className = 'choice-fieldset';
    const legend = document.createElement('legend');
    legend.className = 'field-label';
    legend.textContent = q.label;
    fieldset.append(legend);

    const optionsWrap = document.createElement('div');
    optionsWrap.className = 'choice-grid';

    q.options.forEach((opt, optIdx) => {
      const optId = `answer-${i}-${optIdx}`;
      const label = document.createElement('label');
      label.className = 'choice-card';
      label.htmlFor = optId;

      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = `answer-${i}`;
      radio.id = optId;
      radio.value = opt.value;
      if (savedAnswers[i] === opt.value) radio.checked = true;

      const text = document.createElement('span');
      text.textContent = opt.label;

      label.append(radio, text);
      optionsWrap.append(label);
    });

    fieldset.append(optionsWrap);
    wrapper.append(fieldset);
    return wrapper;
  });

  container.replaceChildren(...nodes);
}

async function api(body) {
  const response = await fetch('/api/study', {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await response.json();
  if (!response.ok) {
    throw Object.assign(new Error(data.error || 'No se pudo completar la petición.'), {
      status: response.status
    });
  }
  return data;
}

function render(data) {
  const changed = current?.index !== data.index || current?.id !== data.id;
  current = data;

  $('welcome').hidden = true;
  $('study').hidden = data.status !== 'active';
  $('result').hidden = data.status === 'active';

  if (data.status !== 'active') {
    flushDebounceCapture();
    individual($('individual'), data.report);
    anonymousComparisonView($('anonymous-comparison'), data.anonymousComparison, data.report);
    return;
  }

  const shortId = data.id.slice(0, 8);
  $('session').textContent = `Sesión anónima · ${shortId}${
    data.kind === 'technical' ? ' · PRUEBA TÉCNICA' : ''
  }`;
  $('session').title = data.id;

  renderProgress(data);

  $('task-title').textContent = data.task.title;
  $('task-prompt').textContent = data.task.prompt;
  $('task-steps').replaceChildren(
    ...data.task.steps.map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    })
  );

  if (changed) {
    flushDebounceCapture();
    pendingCaptures = [];
    editsDelta = 0;
    lastCapturedSignature = '';

    calculator.reset();
    renderQuestions(data.task, data.draft?.answers ?? []);
    $('form-feedback').textContent = '';

    if (data.draft?.values && data.draft.values.some((v) => v !== null)) {
      calculator.setValues(data.draft.values);
      if (data.draft.values.every((v) => typeof v === 'number' && Number.isFinite(v))) {
        lastCapturedSignature = JSON.stringify(data.draft.values);
      }
    }
    $('task-title').focus();
  }

  $('assistance').checked = data.assistance;
  $('assistance').disabled = data.assistance;
  $('submit-task').textContent =
    data.index === (data.totalTasks || 5) - 1 ? 'Guardar y finalizar' : 'Guardar y continuar';
}

function buildDraft() {
  const draftValues = calculator?.getDraftValues();
  const ans = readAnswers();
  if (!draftValues && !ans.some((v) => v !== null)) return undefined;
  return {
    values: draftValues ?? [null, null, null, null],
    answers: ans
  };
}

async function send(operation) {
  busy = true;
  $('submit-task').disabled = true;
  lastOperation = operation;
  setSyncState('Guardando…');
  setStatus('Guardando progreso en Supabase…');

  try {
    const data = await api(operation);
    lastOperation = null;
    pendingCaptures = [];
    editsDelta = 0;
    $('retry').hidden = true;
    render(data);
    setSyncState('Sincronizado');
    setStatus('');
  } catch (e) {
    if (e.status && e.status < 500) {
      lastOperation = null;
      $('retry').hidden = true;
      setSyncState('Revisa los datos');
      setStatus(e.message, true);
    } else {
      $('retry').hidden = false;
      setSyncState('Sin conexión');
      setStatus(`${e.message} Tus datos siguen en esta pantalla; usa «Reintentar guardado».`, true);
    }
  } finally {
    busy = false;
    $('submit-task').disabled = false;
  }
}

async function runAction(actionName, extra = {}) {
  if (busy || !current || current.status !== 'active') return;
  const operation = {
    action: actionName,
    task: current.index,
    requestId: crypto.randomUUID(),
    ...extra
  };
  await send(operation);
}

const guard = (fn) => () => {
  if (lastOperation) {
    setStatus('Primero reintenta el guardado pendiente.', true);
    return;
  }
  return fn();
};

$('retry').onclick = () => {
  if (!busy && lastOperation) send(lastOperation);
};

$('start').onclick = async () => {
  if (busy) return;
  if (!$('consent').checked) {
    setStatus('Marca la casilla de consentimiento para comenzar.', true);
    $('consent').focus();
    return;
  }
  busy = true;
  $('start').disabled = true;
  setStatus('Iniciando sesión anónima…');
  try {
    const data = await api({ action: 'start', consent: true, newSession: true });
    render(data);
    setStatus('');
  } catch (e) {
    setStatus(e.message, true);
  } finally {
    busy = false;
    $('start').disabled = false;
  }
};

$('decision-form').onsubmit = async (e) => {
  e.preventDefault();
  if (busy) return;
  if (lastOperation) {
    setStatus('Primero reintenta el guardado pendiente.', true);
    return;
  }
  $('form-feedback').textContent = '';

  const calcCheck = calculator.validateRequired();
  if (!calcCheck.valid) {
    $('form-feedback').textContent =
      'Completa los cuatro valores válidos en la calculadora antes de guardar y continuar.';
    return;
  }

  const ans = readAnswers();
  const missingIdx = ans.findIndex((v) => v === null);
  if (missingIdx !== -1) {
    $('form-feedback').textContent = 'Responde todas las preguntas de la actividad antes de continuar.';
    const missingEl = $(`answer-${missingIdx}`) || $(`answer-${missingIdx}-0`);
    missingEl?.focus();
    return;
  }

  flushDebounceCapture();
  const capturesBatch = [...pendingCaptures];
  const lastInBatch = capturesBatch.at(-1)?.values;
  if (!sameValues(lastInBatch, calcCheck.values) && JSON.stringify(calcCheck.values) !== lastCapturedSignature) {
    capturesBatch.push({ values: [...calcCheck.values], source: 'submit', at: Date.now() });
  }

  await runAction('complete', {
    calculatorValues: calcCheck.values,
    answers: ans,
    captures: capturesBatch,
    editsDelta
  });
};

$('assistance').onchange = guard(() => runAction('assist'));

$('abandon').onclick = guard(() => {
  flushDebounceCapture();
  return runAction('abandon', {
    captures: [...pendingCaptures],
    editsDelta,
    draft: buildDraft()
  });
});

$('new').onclick = () => {
  current = null;
  pendingCaptures = [];
  editsDelta = 0;
  lastCapturedSignature = '';
  $('result').hidden = true;
  $('welcome').hidden = false;
  $('consent').checked = false;
  setStatus('');
};

async function syncBackground() {
  if (busy || lastOperation || current?.status !== 'active') return;
  const batch = [...pendingCaptures];
  const delta = editsDelta;
  const draft = buildDraft();
  if (!batch.length && delta === 0 && !draft) return;

  setSyncState('Guardando…');
  try {
    await api({
      action: 'sync',
      task: current.index,
      requestId: crypto.randomUUID(),
      captures: batch,
      editsDelta: delta,
      draft
    });
    pendingCaptures = pendingCaptures.slice(batch.length);
    editsDelta = Math.max(0, editsDelta - delta);
    setSyncState('Sincronizado');
  } catch {
    setSyncState('Reintentando…');
  }
}

setInterval(syncBackground, 10000);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') syncBackground();
});

window.addEventListener('pagehide', () => {
  if (current?.status === 'active') {
    flushDebounceCapture();
    const payload = {
      action: 'sync',
      task: current.index,
      requestId: crypto.randomUUID(),
      captures: pendingCaptures,
      editsDelta,
      draft: buildDraft()
    };
    navigator.sendBeacon('/api/study', new Blob([JSON.stringify(payload)], { type: 'application/json' }));
  }
});

calculator = window.Evently.EventCalculator.init({
  startEmpty: true,
  onChange(_desglose, meta) {
    if (!current || current.status !== 'active') return;
    if (meta.source === 'programmatic') return;
    editsDelta++;

    if (meta.source === 'preset' || meta.source === 'reset') {
      flushDebounceCapture();
      if (meta.isComplete) {
        queueCapture(meta.values, meta.source);
        if (pendingCaptures.length >= 4) syncBackground();
      }
      return;
    }

    flushDebounceCapture();
    if (meta.isComplete) {
      autoCaptureTimer = setTimeout(() => {
        queueCapture(meta.values, 'auto');
        if (pendingCaptures.length >= 4) syncBackground();
      }, 650);
    }
  }
});

try {
  const existing = await api();
  render(existing);
  setStatus('');
} catch (e) {
  if (!e.message.includes('No hay una sesión')) {
    setStatus(e.message, true);
  }
}
