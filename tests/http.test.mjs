import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'sf-http-'));
delete process.env.DATABASE_URL;delete process.env.REDIS_URL;delete process.env.APP_ORIGIN;
const {createServer}=await import('../src/server/main.mjs');
test('packaged HTTP server serves the interface, sets a session cookie and processes a real support request',async()=>{
 const server=createServer(),socketPath=process.platform==='win32'?'\\\\.\\pipe\\supportflow-'+randomUUID():join(process.env.DATA_DIR,'http.sock');
 await new Promise((ok,no)=>server.once('error',no).listen(socketPath,ok));
 function call(path,body,cookie){return new Promise((ok,no)=>{
   const req=http.request({socketPath,path,method:body?'POST':'GET',headers:{host:'localhost','content-type':'application/json',...(cookie?{cookie}:{})}},res=>{let text='';res.setEncoding('utf8');res.on('data',b=>text+=b);res.on('end',()=>ok({code:res.statusCode,headers:res.headers,text}));});
   req.on('error',no);req.end(body?JSON.stringify(body):undefined);
 });}
 try{
   const home=await call('/');assert.equal(home.code,200);assert.match(home.text,/local-app.js/);
   for(const path of ['/style.css','/local-app.js','/support-widget.js']){const asset=await call(path);assert.equal(asset.code,200);assert.ok(asset.text.length>200);}
   const login=await call('/api/register',{name:'HTTP Tester',workspace:'HTTP QA',email:'qa@example.test',password:'real-http-test-password'});
   assert.equal(login.code,200);assert.match(login.headers['set-cookie'][0],/HttpOnly/);
   const cookie=login.headers['set-cookie'][0].split(';')[0],r=await call('/api/tickets',{email:'customer@example.test',message:'I need a refund'},cookie);
   assert.equal(r.code,200);assert.equal(JSON.parse(r.text).status,'waiting_for_human');
   const s=JSON.parse((await call('/api/state',null,cookie)).text);assert.equal(s.tickets[0].assigned_team,'Billing');
 }finally{await new Promise(ok=>server.close(ok));}
});

