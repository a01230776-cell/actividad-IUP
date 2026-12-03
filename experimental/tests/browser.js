// Prueba de interfaz con API simulada. No es evidencia experimental ni prueba de Supabase real.
import assert from 'node:assert/strict';
import {initial,transition,participant,comparison} from '../server/model.js';
import {tasks} from '../server/tasks.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
let state,id='00000000-0000-4000-8000-000000000001',failNext=false;
await page.route('**/api/study**',async route=>{
 const request=route.request(),body=request.postDataJSON();
 if(failNext){failNext=false;return route.fulfill({status:503,json:{error:'Fallo técnico simulado de conexión'}});}
 try{
  if(request.url().includes('report=all'))return route.fulfill({json:comparison(state?[{id,state}]:[])});
  if(body?.action==='start'){state=initial('technical',Date.now());}
  else if(body)state=transition(state,body,Date.now());
  if(!state)return route.fulfill({status:401,json:{error:'No hay una sesión en este navegador.'}});
  return route.fulfill({json:participant(id,state)});
 }catch(e){return route.fulfill({status:e.status||500,json:{error:e.message}});}
});
await page.goto('http://127.0.0.1:3000');
assert.equal(await page.locator('#study').isVisible(),false);
await page.click('#start');assert.match(await page.locator('#status').innerText(),/acepta/);
await page.check('#consent');await page.fill('#access','fixture');await page.click('#start');await page.locator('#study').waitFor({state:'visible'});
for(let task=0;task<5;task++){
 for(let k=0;k<3;k++){
  const vals=[40+k,180,2200,3500];
  for(const [i,key]of ['ec-guests','ec-food','ec-decor','ec-venue'].entries())await page.fill('#'+key,String(vals[i]));
  if(task===0&&k===0)failNext=true;
  await page.click('#capture');
  if(task===0&&k===0){await page.locator('#retry').waitFor({state:'visible'});await page.click('#retry');}
  await page.waitForFunction(n=>document.querySelectorAll('#captures li').length===n,k+1);
 }
 assert.match(await page.locator('#ec-total-cost').innerText(),/13,260/);
 if(task===0){await page.reload();await page.locator('#study').waitFor({state:'visible'});assert.equal(await page.locator('#captures li').count(),3);}
 for(const [i,value]of tasks[task].expected.entries())await page.fill(`#answer-${i}`,String(value));
 await page.locator('#answers button').click();await page.waitForFunction(()=>document.querySelector('#saved').textContent.startsWith('1 intento'));
 await page.click('#next');
 if(task<4)await page.waitForFunction(n=>document.querySelector('#task-title').textContent.startsWith(n+'.'),task+2);
}
await page.locator('#result').waitFor({state:'visible'});assert.match(await page.locator('#individual').innerText(),/100%/);assert.match(await page.locator('#individual').innerText(),/No cumple/);
await page.goto('http://127.0.0.1:3000/reports.html');await page.fill('#token','test');await page.locator('#login button').click();await page.waitForFunction(()=>document.querySelector('#reports').textContent.includes('Sin datos reales'));assert.match(await page.locator('#reports').innerText(),/Técnicas excluidas: 1/);
await page.setViewportSize({width:390,height:844});await page.goto('http://127.0.0.1:3000');await page.locator('#result').waitFor({state:'visible'});await page.click('#new');
assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
assert.deepEqual(errors,[]);
await browser.close();console.log('PASS: consentimiento, cinco tareas, cálculos, reintento, recarga, reporte individual, exclusión técnica y ancho móvil. API simulada; cero datos experimentales creados.');
