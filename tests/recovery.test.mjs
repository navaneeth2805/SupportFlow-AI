import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'supportflow-recovery-'));delete process.env.DATABASE_URL;delete process.env.REDIS_URL;delete process.env.APP_ORIGIN;
const {authenticate}=await import('../src/services/auth.mjs');
const {transaction}=await import('../src/db/store.mjs');
const {intake,processJob}=await import('../src/services/pipeline.mjs');
const {model,sendEmail}=await import('../src/services/providers.mjs');
const {seal}=await import('../src/services/security.mjs');
const setup=async name=>(await authenticate('register',{workspace:name,name,email:name+'@test.local',password:'long-test-password!'})).workspace;
test('durable intake idempotency with conflicting payload rejection',async()=>{
 const w=await setup('idem'),original={customer_id:'C100',message:'Need help with access.'};
 const r=await intake(w,original,'unique-event');await processJob(w,r.job);
 const retry=await intake(w,original,'unique-event');assert.equal(retry.replay.ticket_id,r.ticket.key);
 await assert.rejects(()=>intake(w,{...original,message:'Different content'},'unique-event'),/different input/);
 assert.equal((await transaction(w,db=>db.list('Ticket',{workspaceId:w}))).length,1);
});
test('lease recovery preserves completed stages and never reroutes security tickets',async()=>{
 const w=await setup('recover'),r=await intake(w,{customer_id:'c',message:'My account was hacked'});
 await transaction(w,async db=>{const j=await db.one('Job',{id:r.job});await db.update('Job',j,{state:'running',lease:'crashed',leaseAt:0});await db.add('AutomationRule',{workspaceId:w},{name:'Route all',field:'always',priority:1,action:'assign_team',team:'Billing',enabled:true});});
 await processJob(w,r.job);const t=await transaction(w,db=>db.one('Ticket',{id:r.ticket.id}));assert.equal(t.data.assigned_team,'Security');assert.equal(t.data.priority,'critical');
 const commits=await transaction(w,db=>db.list('AutomationExecution',{workspaceId:w}));assert.equal(commits.length,1);
});
test('provider adapters use separate credentials, request envelopes and explicit mail receipts',async()=>{
 const original=globalThis.fetch;const calls=[];globalThis.fetch=async(url,options)=>{calls.push({url,options});const response=url.includes('anthropic')?{content:[{text:'A'}]}:url.includes('openai')?{choices:[{message:{content:'O'}}]}:url.includes('googleapis')?{candidates:[{content:{parts:[{text:'G'}]}}]}:{id:'test-receipt'};return Response.json(response);};
 try{
 for(const [p,r] of [['Anthropic','A'],['OpenAI','O'],['Gemini','G']])assert.equal(await model(p,'test-secret','fixture','system','untrusted'),r);
 assert.equal(calls[0].options.headers['x-api-key'],'test-secret');assert.equal(calls[1].options.headers.Authorization,'Bearer test-secret');assert.equal(calls[2].options.headers['x-goog-api-key'],'test-secret');
 assert.equal(await sendEmail({from_email:'team@test.local'},'Resend',{secret:seal('fixture')},{to:'user@test.local',subject:'Help',body:'Received'},'mail-test'),'test-receipt');
 globalThis.fetch=async()=>Response.json({});await assert.rejects(()=>sendEmail({from_email:'team@test.local'},'Resend',{secret:seal('fixture')},{to:'user@test.local'},'test'),/receipt/);
 }finally{globalThis.fetch=original;}
});

