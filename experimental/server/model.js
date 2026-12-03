import {VERSION,tasks,publicTask,grade} from './tasks.js';
export function initial(kind,now){return {version:VERSION,kind,consent:'v1.0',status:'active',startedAt:now,lastSeenAt:now,endedAt:null,assistance:false,index:0,revision:0,receipts:[],tasks:tasks.map((_,i)=>({startedAt:i===0?now:null,endedAt:null,captures:[],attempts:[],draft:null,completed:false}))};}
export function fail(message,status=400){const e=new Error(message);e.status=status;throw e;}
function values(v){return Array.isArray(v)&&v.length===4&&v.every(x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=10000000)&&Number.isInteger(v[0])&&v[0]<=100000;}
export function transition(old,cmd,now){
 const s=structuredClone(old);
 if(typeof cmd.requestId!=='string'||! /^[0-9a-f-]{36}$/i.test(cmd.requestId))fail('Identificador de operación inválido.');
 if(s.receipts.includes(cmd.requestId))return s;
 if(s.status!=='active')fail('La sesión ya terminó.',409);
 const t=s.tasks[s.index];
 if(['capture','submit','next','heartbeat'].includes(cmd.action)&&cmd.task!==s.index)fail('La tarea cambió. Recarga para recuperar el estado.',409);
 if(cmd.action==='heartbeat'){
  if(cmd.draft){if(!values(cmd.draft.values)||!Array.isArray(cmd.draft.answers)||cmd.draft.answers.length>5||cmd.draft.answers.some(v=>v!==null&&(typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>1e12)))fail('Borrador inválido.');t.draft=cmd.draft;}
 }else if(cmd.action==='capture'){
  if(!values(cmd.values))fail('Revisa los parámetros: valores no negativos e invitados enteros.');
  if(t.captures.length>=60)fail('Límite de 60 escenarios por tarea.');
  t.captures.push({values:cmd.values,at:now});
 }else if(cmd.action==='submit'){
  if(new Set(t.captures.map(c=>JSON.stringify(c.values))).size<3)fail('Registra al menos tres escenarios distintos antes de responder.');
  if(!Array.isArray(cmd.answers)||cmd.answers.length!==tasks[s.index].expected.length||cmd.answers.some(v=>typeof v!=='number'||!Number.isFinite(v)||v<0||v>1e12))fail('Completa todas las respuestas numéricas.');
  if(t.attempts.length>=100)fail('Límite de 100 intentos por tarea.');
  t.attempts.push({answers:cmd.answers,correct:grade(s.index,cmd.answers),at:now});
  if(t.draft)t.draft.answers=cmd.answers;
 }else if(cmd.action==='next'){
  if(!t.attempts.length)fail('Guarda tu respuesta antes de continuar.');
  t.completed=true;t.endedAt=now;
  if(s.index===4){s.status='completed';s.endedAt=now;}else{s.index++;s.tasks[s.index].startedAt=now;}
 }else if(cmd.action==='abandon'){s.status='incomplete';s.endedAt=now;t.endedAt=now;
 }else if(cmd.action==='assist'){s.assistance=true;
 }else fail('Operación no permitida.');
 s.lastSeenAt=now;s.revision++;s.receipts.push(cmd.requestId);
 // Límite acotado: los reintentos de operaciones recientes siguen siendo idempotentes.
 s.receipts=s.receipts.slice(-1000);
 return s;
}
export function report(id,s,now=Date.now()){
 const stale=s.status==='active'&&now-s.lastSeenAt>120000;
 const status=stale?'incomplete':s.status;
 const end=s.endedAt??s.lastSeenAt;
 const durationMs=Math.max(0,end-s.startedAt);
 const detail=s.tasks.map((t,i)=>({task:i+1,completed:t.completed,correct:t.completed&&!!t.attempts.at(-1)?.correct,attempts:t.attempts.length,durationMs:t.startedAt===null?null:Math.max(0,(t.endedAt??end)-t.startedAt),responses:t.attempts,captures:t.captures,draft:t.draft,expected:tasks[i].expected}));
 const correct=detail.filter(t=>t.correct).length;
 return {hypothesisDefinition:'Al menos 4 de 5 tareas correctas, sin asistencia declarada, en una sesión completa de 10 a 15 minutos. La asistencia es autodeclarada y no puede comprobarse automáticamente.',id,version:s.version,kind:s.kind,status,startedAt:s.startedAt,lastSeenAt:s.lastSeenAt,durationMs,durationEstimated:!s.endedAt,assistance:s.assistance,completed:detail.filter(t=>t.completed).length,correct,accuracy:correct/5*100,attempts:detail.reduce((n,t)=>n+t.attempts,0),hypothesis:status==='active'?'pending':s.status==='completed'&&correct>=4&&!s.assistance&&durationMs>=600000&&durationMs<=900000?'met':'not_met',tasks:detail};
}
export function participant(id,s){
 if(s.status!=='active')return {id,status:s.status,report:report(id,s)};
 const t=s.tasks[s.index];return {id,status:s.status,kind:s.kind,version:s.version,index:s.index,revision:s.revision,startedAt:s.startedAt,assistance:s.assistance,task:publicTask(s.index),captures:t.captures,attempts:t.attempts.length,answers:t.attempts.at(-1)?.answers??[],draft:t.draft};
}
export function comparison(rows,now=Date.now()){
 const sessions=rows.filter(r=>r.state.kind==='real').map(r=>report(r.id,r.state,now));
 const versions=[...new Set(sessions.map(s=>s.version))].map(version=>{const list=sessions.filter(s=>s.version===version);return {version,n:list.length,meanAccuracy:list.reduce((a,s)=>a+s.accuracy,0)/list.length,meanDurationMs:list.reduce((a,s)=>a+s.durationMs,0)/list.length,met:list.filter(s=>s.hypothesis==='met').length,pending:list.filter(s=>s.hypothesis==='pending').length,incomplete:list.filter(s=>s.status==='incomplete').length};});
 return {source:'Supabase',generatedAt:now,sessions,versions,technicalExcluded:rows.filter(r=>r.state.kind==='technical').length};
}
