import {individual} from './report-view.js';
const $=id=>document.getElementById(id);
let current=null,busy=false,calculator,lastOperation=null;
const fields=['ec-guests','ec-food','ec-decor','ec-venue'];
const status=text=>{$('status').textContent=text;};
const values=()=>fields.map(id=>$(id).value===''?NaN:Number($(id).value));
const answers=()=>[...$('answer-fields').querySelectorAll('input')].map(el=>el.value===''?null:Number(el.value));
async function api(body){const response=await fetch('/api/study',{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const data=await response.json();if(!response.ok)throw Object.assign(new Error(data.error),{status:response.status});return data;}
function render(data){
 const changed=current?.index!==data.index||current?.id!==data.id;current=data;
 $('welcome').hidden=true;$('study').hidden=data.status!=='active';$('result').hidden=data.status==='active';
 if(data.status!=='active'){individual($('individual'),data.report);return;}
 $('session').textContent=`Sesión ${data.id} · ${data.version}${data.kind==='technical'?' · PRUEBA TÉCNICA':''}`;
 $('task-title').textContent=data.task.title;$('task-prompt').textContent=data.task.prompt;
 $('task-steps').replaceChildren(...data.task.steps.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
 if(changed){
  calculator.reset();$('answer-fields').replaceChildren(...data.task.labels.map((text,i)=>{const group=document.createElement('div'),label=document.createElement('label'),input=document.createElement('input');label.className='field-label';label.htmlFor=`answer-${i}`;label.textContent=text;input.id=`answer-${i}`;input.type='number';input.min='0';input.step='0.01';input.required=true;input.className='field-input';input.value=data.draft?.answers?.[i]??data.answers[i]??'';group.append(label,input);return group;}));
  const saved=data.draft?.values??data.captures.at(-1)?.values;
  if(saved){fields.forEach((id,i)=>{$(id).value=saved[i];$(id).dispatchEvent(new Event('input'));});}
  $('task-title').focus();
 }
 $('captures').replaceChildren(...data.captures.map((c,i)=>{const li=document.createElement('li');const [g,f,d,v]=c.values;li.textContent=`${i+1}. ${g} invitados · comida $${f} · decoración $${d} · lugar $${v} · total $${g*f+d+v}`;return li;}));
 $('saved').textContent=`${data.attempts} intento(s) guardado(s). Puedes revisar y volver a enviar antes de continuar.`;
 $('assistance').checked=data.assistance;$('assistance').disabled=data.assistance;
 $('next').textContent=data.index===4?'Finalizar y ver reporte':'Continuar a la siguiente tarea';
}
async function action(action,extra={}){
 if(busy||!current||current.status!=='active')return;
 const operation={action,task:current.index,requestId:crypto.randomUUID(),...extra};
 await send(operation);
}
async function send(operation){
 busy=true;lastOperation=operation;status('Guardando en Supabase…');
 try{const data=await api(operation);lastOperation=null;render(data);status('Guardado confirmado en Supabase.');}
 catch(e){if(e.status&&e.status<500){lastOperation=null;status(e.message);}else status(`${e.message} Lo no confirmado permanece solo en esta pestaña. Usa «Reintentar guardado» antes de continuar.`);}
 finally{busy=false;$('retry').hidden=!lastOperation;}
}
const retry=document.createElement('button');retry.id='retry';retry.className='btn btn--outline';retry.textContent='Reintentar guardado';retry.hidden=true;$('status').after(retry);retry.onclick=()=>{if(!busy&&lastOperation)send(lastOperation);};
// No permitir que una nueva operación reemplace una escritura pendiente.
const guard=fn=>()=>{if(lastOperation){status('Primero reintenta la operación pendiente.');return;}return fn();};
$('start').onclick=async()=>{if(busy)return;if(!$('consent').checked){status('Lee y acepta el aviso para comenzar.');return;}busy=true;try{render(await api({action:'start',consent:true,code:$('access').value}));$('access').value='';status('Sesión iniciada y guardada en Supabase.');}catch(e){status(e.message);}finally{busy=false;}};
$('capture').onclick=guard(()=>{if(values().some(v=>!Number.isFinite(v))){status('Completa los cuatro parámetros.');return;}action('capture',{values:values()});});
$('answers').onsubmit=e=>{e.preventDefault();if(lastOperation){status('Primero reintenta la operación pendiente.');return;}action('submit',{answers:answers()});};
$('next').onclick=guard(()=>{if(JSON.stringify(answers())!==JSON.stringify(current.answers)){status('Guarda la respuesta actual antes de continuar.');return;}action('next');});
$('abandon').onclick=guard(()=>action('abandon'));
$('assistance').onchange=guard(()=>action('assist'));
$('new').onclick=()=>{current=null;$('result').hidden=true;$('welcome').hidden=false;$('consent').checked=false;status('Puedes iniciar una nueva sesión. La anterior permanece en Supabase.');};
function draft(){const v=values();return v.every(Number.isFinite)?{values:v,answers:answers()}:undefined;}
async function heartbeat(){if(busy||lastOperation||current?.status!=='active')return;const operation={action:'heartbeat',task:current.index,requestId:crypto.randomUUID(),draft:draft()};try{await api(operation);}catch{status('Sin confirmación de conexión. Los cambios recientes podrían no estar guardados.');}}
setInterval(heartbeat,15000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')heartbeat();});
window.addEventListener('pagehide',()=>{if(current?.status==='active')navigator.sendBeacon('/api/study',new Blob([JSON.stringify({action:'heartbeat',task:current.index,requestId:crypto.randomUUID(),draft:draft()})],{type:'application/json'}));});
calculator=window.Evently.EventCalculator.init();
try{render(await api());status('Sesión recuperada de Supabase.');}catch(e){if(!e.message.includes('No hay una sesión'))status(e.message);}
