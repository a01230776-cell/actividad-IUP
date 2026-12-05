// Prueba de interfaz con API simulada. No es evidencia experimental ni prueba de Supabase real.
import assert from 'node:assert/strict';
import { initial, transition, participant, comparison, publicComparison } from '../server/model.js';
import { tasks } from '../server/tasks.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

let state;
const id = '00000000-0000-4000-8000-000000000001';
let failNext = false;

await page.route('**/api/study**', async (route) => {
  const request = route.request();
  const body = request.postDataJSON();
  if (failNext) {
    failNext = false;
    return route.fulfill({ status: 503, json: { error: 'Fallo técnico simulado de conexión' } });
  }
  try {
    if (request.url().includes('report=all')) {
      return route.fulfill({ json: comparison(state ? [{ id, state }] : []) });
    }
    if (body?.action === 'start') {
      state = initial('technical', Date.now());
    } else if (body) {
      state = transition(state, body, Date.now());
    }
    if (!state) {
      return route.fulfill({ status: 401, json: { error: 'No hay una sesión en este navegador.' } });
    }
    const comp = state.status !== 'active' ? publicComparison([{ id, state }], id) : null;
    return route.fulfill({ json: participant(id, state, comp) });
  } catch (e) {
    return route.fulfill({ status: e.status || 500, json: { error: e.message } });
  }
});

await page.goto('http://127.0.0.1:3000');
assert.equal(await page.locator('#study').isVisible(), false);
await page.click('#start');
assert.match(await page.locator('#status').innerText(), /consentimiento/);
await page.check('#consent');
await page.click('#start');
await page.locator('#study').waitFor({ state: 'visible' });

for (let task = 0; task < 5; task++) {
  assert.match(await page.locator('#progress-label').innerText(), new RegExp(`Actividad ${task + 1} de 5`));
  const cfg = tasks[task].expectedConfig;
  for (const [i, key] of ['ec-guests', 'ec-food', 'ec-decor', 'ec-venue'].entries()) {
    await page.fill('#' + key, String(cfg[i]));
  }
  for (const [i, q] of tasks[task].questions.entries()) {
    const val = tasks[task].expectedAnswers[i];
    if (q.type === 'number') {
      await page.fill(`#answer-${i}`, String(val));
    } else {
      await page.check(`input[name="answer-${i}"][value="${val}"]`);
    }
  }
  if (task === 0) {
    failNext = true;
    await page.click('#submit-task');
    await page.locator('#retry').waitFor({ state: 'visible' });
    await page.click('#retry');
    await page.waitForFunction(() => document.querySelector('#task-title').textContent.startsWith('2.'));
    await page.reload();
    await page.locator('#study').waitFor({ state: 'visible' });
    assert.match(await page.locator('#task-title').innerText(), /^2\./);
  } else {
    await page.click('#submit-task');
    if (task < 4) {
      await page.waitForFunction((n) => document.querySelector('#task-title').textContent.startsWith(n + '.'), task + 2);
    }
  }
}

await page.locator('#result').waitFor({ state: 'visible' });
assert.match(await page.locator('#individual').innerText(), /100%/);
assert.match(await page.locator('#anonymous-comparison').innerText(), /Aún no hay sesiones reales anteriores/);

await page.goto('http://127.0.0.1:3000/reports.html');
await page.fill('#token', 'test');
await page.locator('#login button').click();
await page.waitForFunction(() => document.querySelector('#reports').textContent.includes('Sin datos reales'));
assert.match(await page.locator('#reports').innerText(), /Pruebas técnicas excluidas: 1/);

await page.setViewportSize({ width: 390, height: 844 });
await page.goto('http://127.0.0.1:3000');
await page.locator('#result').waitFor({ state: 'visible' });
assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
await page.click('#new');
await page.locator('#welcome').waitFor({ state: 'visible' });

assert.deepEqual(errors, []);
await browser.close();
console.log('PASS: flujo completo v1.1 en Chrome.');
