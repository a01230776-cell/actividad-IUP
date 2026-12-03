// Dobles de prueba aislados en memoria: nunca se escriben participantes ficticios en Supabase.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import handler from '../api/study.js';
const rows=new Map();
process.env.SUPABASE_URL='https://unit.invalid';process.env.SUPABASE_SECRET_KEY='unit-secret';process.env.ADMIN_TOKEN='unit-admin';process.env.PARTICIPANT_CODE='unit-access';
globalThis.fetch=async(url,options={})=>{const u=new URL(url);let result=[];if(options.method==='POST'){const row=JSON.parse(options.body);rows.set(row.id,row);result=[row];}else if(options.method==='PATCH'){const id=u.searchParams.get('id').slice(3),revision=Number(u.searchParams.get('revision').slice(3));const row=rows.get(id);if(row.revision===revision){Object.assign(row,JSON.parse(options.body));result=[row];}}else{const id=u.searchParams.get('id')?.slice(3);result=id?(rows.has(id)?[rows.get(id)]:[]):[...rows.values()];}return {ok:true,status:200,json:async()=>structuredClone(result)};};
async function request(body,{cookie,admin=false,query={},origin}={}){const headers={host:'localhost',...(cookie?{cookie}:{}),...(admin?{authorization:'Bearer unit-admin'}:{}),...(origin?{origin}:{})};const result={headers:{}};const res={setHeader(k,v){result.headers[k]=v;},status(n){result.status=n;return this;},json(v){result.body=v;return this;}};await handler({method:body?'POST':'GET',headers,query,body},res);return result;}
test('API: consent, auth, isolated cookies, save/reload, retry, closure, reports',async()=>{
 assert.equal((await request({action:'start',code:'unit-access'})).status,400);
 assert.equal((await request({action:'start',consent:true,kind:'technical'})).status,401);
 assert.equal((await request(undefined,{query:{report:'all'}})).status,401);
 assert.equal((await request({action:'start',consent:true,code:'unit-access'},{origin:'https://evil.invalid'})).status,403);
 const started=await request({action:'start',consent:true,kind:'technical'},{admin:true});assert.equal(started.status,201);
 const cookie=started.headers['Set-Cookie'].split(';')[0];assert(cookie.includes('evently_session='));assert(started.headers['Set-Cookie'].includes('HttpOnly'));
 assert(!JSON.stringify(started.body).includes('expected'));
 const command={action:'capture',task:0,requestId:randomUUID(),values:[40,180,2200,3500]};
 assert.equal((await request(command,{cookie})).status,200);await request(command,{cookie});
 const resumed=await request(undefined,{cookie});assert.equal(resumed.body.captures.length,1);
 const forged=cookie.slice(0,-1)+(cookie.endsWith('0')?'1':'0');assert.equal((await request(undefined,{cookie:forged})).status,401);
 const ended=await request({action:'abandon',requestId:randomUUID()},{cookie});assert.equal(ended.body.report.status,'incomplete');
 assert.equal((await request({action:'assist',requestId:randomUUID()},{cookie})).status,409);
 const report=await request(undefined,{admin:true,query:{report:'all'}});assert.equal(report.body.sessions.length,0);assert.equal(report.body.technicalExcluded,1);
 assert(!JSON.stringify(report.body).includes('token_hash'));
});
