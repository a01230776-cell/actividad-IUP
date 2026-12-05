import { comparative } from './report-view.js';

let token = '';
let data;
const $ = (id) => document.getElementById(id);

async function call(body) {
  const r = await fetch(body ? '/api/study' : '/api/study?report=all', {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.error);
  return result;
}

$('login').onsubmit = async (e) => {
  e.preventDefault();
  token = $('token').value;
  $('token').value = '';
  try {
    data = await call();
    comparative($('reports'), data);
    $('reports').hidden = false;
    ['technical', 'export', 'logout'].forEach((id) => ($(id).hidden = false));
    $('status').textContent = 'Consulta confirmada en Supabase. Vuelve a consultar para actualizar.';
  } catch (err) {
    $('reports').hidden = true;
    $('status').textContent = err.message;
  }
};

$('technical').onclick = async () => {
  try {
    const s = await call({ action: 'start', kind: 'technical', consent: true });
    if (s.kind !== 'technical') {
      throw Error('Ya hay una sesión real activa en este navegador. Termínala antes de iniciar una prueba técnica.');
    }
    location.href = '/';
  } catch (err) {
    $('status').textContent = err.message;
  }
};

$('export').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'evently-sesiones-reales-v1.1.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

$('logout').onclick = () => {
  token = '';
  data = null;
  $('reports').replaceChildren();
  $('reports').hidden = true;
  ['technical', 'export', 'logout'].forEach((id) => ($(id).hidden = true));
  $('status').textContent = 'Acceso cerrado.';
};
