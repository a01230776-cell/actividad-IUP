import {randomUUID,randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {rest} from '../server/db.js';
import {initial,transition,participant,comparison,fail} from '../server/model.js';
const hash=v=>createHash('sha256').update(v).digest('hex');
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length>0&&timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)));
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 try{
  if(!['GET','POST'].includes(req.method))fail('Método no permitido.',405);
  if(req.method==='POST'&&req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)fail('Origen no permitido.',403);
  const admin=equal(req.headers.authorization,`Bearer ${process.env.ADMIN_TOKEN||randomBytes(32).toString('hex')}`);
  let body;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body??{};}catch{fail('JSON inválido.');}
  if(!body||typeof body!=='object'||Array.isArray(body))fail('Petición inválida.');
  if(Buffer.byteLength(JSON.stringify(body))>16000)fail('Petición demasiado grande.',413);
  if(req.method==='GET'&&req.query?.report==='all'){
   if(!admin)fail('Acceso restringido.',401);
   let rows=[],offset=0;
   while(true){const page=await rest(`evently_sessions?select=id,state&order=created_at.asc,id.asc&offset=${offset}&limit=500`);rows.push(...page);if(page.length<500)break;offset+=500;}
   return res.status(200).json(comparison(rows));
  }
  const cookie=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('evently_session='))?.slice(16);
  let id,token,row;
  if(cookie){[id,token]=cookie.split('.');if(!/^[0-9a-f-]{36}$/.test(id)||! /^[0-9a-f]{64}$/.test(token||''))fail('Sesión inválida.',401);[row]=await rest(`evently_sessions?id=eq.${id}&select=*`);if(!row||!equal(row.token_hash,hash(token)))fail('Sesión inválida.',401);}
  if(req.method==='POST'&&body.action==='start'){
   if(row&&row.state.status==='active')return res.status(200).json(participant(id,row.state));
   if(body.consent!==true)fail('El consentimiento es necesario.');
   const kind=body.kind==='technical'?'technical':'real';
   if(kind==='technical'&&!admin)fail('Las pruebas técnicas requieren acceso de investigadora.',401);
   if(kind==='real'&&(!process.env.PARTICIPANT_CODE||!equal(body.code,process.env.PARTICIPANT_CODE)))fail('Código de participación inválido o no configurado.',403);
   id=randomUUID();token=randomBytes(32).toString('hex');const state=initial(kind,Date.now());
   await rest('evently_sessions',{method:'POST',body:JSON.stringify({id,token_hash:hash(token),state,revision:0})});
   res.setHeader('Set-Cookie',`evently_session=${id}.${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${process.env.NODE_ENV==='production'?'; Secure':''}`);
   return res.status(201).json(participant(id,state));
  }
  if(!row)fail('No hay una sesión en este navegador.',401);
  if(req.method==='GET')return res.status(200).json(participant(id,row.state));
  for(let retry=0;retry<4;retry++){
   const state=transition(row.state,body,Date.now());
   if(state.revision===row.revision)return res.status(200).json(participant(id,state));
   const saved=await rest(`evently_sessions?id=eq.${id}&revision=eq.${row.revision}`,{method:'PATCH',body:JSON.stringify({state,revision:state.revision})});
   if(saved.length)return res.status(200).json(participant(id,saved[0].state));
   [row]=await rest(`evently_sessions?id=eq.${id}&select=*`);
  }
  fail('Hay otra operación en curso. Reintenta.',409);
 }catch(e){res.status(e.status||500).json({error:e.status?e.message:'Error del servidor. No se confirmó el guardado.'});}
}
