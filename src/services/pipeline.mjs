import {randomUUID} from 'node:crypto';
import {now,transaction} from '../db/store.mjs';
import {HttpError,requireThat,token,digest} from './security.mjs';
import {aiConfig,generate,sendEmail} from './providers.mjs';
import {normalize} from '../engine/normalize.mjs';
import {classify} from '../engine/classify.mjs';
import {retrieve} from '../engine/retrieve.mjs';
import {validateReply} from '../engine/validateReply.mjs';
import {decide} from '../engine/decide.mjs';
import {escalationEmail} from '../engine/escalationEmail.mjs';
import {defaults} from '../engine/contracts.mjs';
export const event=(db,w,t,kind,extra={})=>db.add('AnalyticsEvent',{workspaceId:w,ticketId:t,key:kind},extra);
export const audit=(db,w,actor,action,target)=>db.add('AuditLog',{workspaceId:w,key:action},{actor,target});
export function publicResult(t){
  const d=t.data;
  if(d.status==='PROCESSING')return {success:true,ticket_id:t.key,status:'processing'};
  if(d.status==='FAILED')return {success:false,ticket_id:t.key,error:'PROCESSING_ERROR',message:'Your request was received but requires additional processing.'};
  return d.escalated?{success:true,ticket_id:t.key,status:'waiting_for_human',escalated:true,message:d.response}:{success:true,ticket_id:t.key,status:'processed',escalated:false,intent:d.detected_intent,priority:d.priority,response:d.response};
}
export async function intake(wid,input,idempotencyKey=null){
  return transaction(wid,async db=>{
    const w=await db.one('Workspace',{id:wid});requireThat(w,404,'Workspace not found.');
    const ctx=normalize({...defaults,...w.data,body:input},randomUUID());
    if(!ctx.valid) {
      await db.add('ErrorLog',{workspaceId:wid},{stage:'VALIDATING',code:'VALIDATION_ERROR',details:ctx.errors});
      return {invalid:ctx.errors};
    }
    const rq=ctx.request,k={workspaceId:wid,key:rq.customer_key};
    const replayKey=idempotencyKey?'receipt-'+digest(idempotencyKey):null;
    const normalizedDigest=digest(JSON.stringify(rq));
    if(replayKey){
      const previous=await db.one('TicketInteraction',{workspaceId:wid,key:replayKey});
      if(previous){
        requireThat(previous.data.digest===normalizedDigest,409,'Idempotency key was used with different input.');
        const t=await db.one('Ticket',{id:previous.ticketId,workspaceId:wid});
        return {replay:publicResult(t)};
      }
    }
    let customer=await db.one('Customer',k);
    const prior=customer?await db.list('Ticket',{workspaceId:wid,customerId:customer.id}):[];
    const dup=prior.find(t=>Date.now()-Date.parse(t.createdAt)<=ctx.config.duplicate_window_minutes*60000&&t.data.fingerprint===ctx.meta.fingerprint&&t.data.original_message.toLowerCase()===rq.message.toLowerCase());
    if(dup){if(replayKey)await db.add('TicketInteraction',{workspaceId:wid,ticketId:dup.id,key:replayKey},{digest:normalizedDigest});await db.update('Ticket',dup,{interaction_count:(dup.data.interaction_count||1)+1});await db.update('Customer',customer,{last_interaction_at:now()});await db.add('TicketInteraction',{workspaceId:wid,ticketId:dup.id,key:'duplicate'},{});await event(db,wid,dup.id,'Duplicate received');return {duplicate:{success:true,ticket_id:dup.key,status:'duplicate',ticket_status:dup.data.status,escalated:!!dup.data.escalated,message:'We have already received this request and it is being handled.'}};}
    const open=prior.filter(t=>!['RESOLVED','CLOSED'].includes(t.data.status));
    ctx.customer={is_new:!customer,existing_name:customer?.data.name||'',existing_customer_id:customer?.data.customer_id||'',existing_consent:customer?.data.consent??false,first_seen_at:customer?.createdAt||now(),total_tickets:prior.length,open_ticket_count:open.length,open_tickets:open.slice(0,5).map(t=>({ticket_id:t.key,intent:t.data.detected_intent,status:t.data.status,summary:t.data.ai_summary}))};
    const cData={name:rq.name||customer?.data.name||'',email:rq.email||customer?.data.email||'',consent:rq.consent??customer?.data.consent??null,customer_id:rq.customer_id||customer?.data.customer_id||'',total_tickets:prior.length+1,last_ticket_id:ctx.meta.ticket_id,last_interaction_at:now()};
    customer=customer?await db.update('Customer',customer,cData):await db.add('Customer',k,cData);
    const access=token(),t=await db.add('Ticket',{workspaceId:wid,customerId:customer.id,key:ctx.meta.ticket_id},{...rq,original_message:rq.message,customer_name:cData.name,customer_email:cData.email,fingerprint:ctx.meta.fingerprint,execution_id:ctx.meta.execution_id,accessHash:digest(access),status:'PROCESSING',interaction_count:1,priority:rq.priority==='urgent'?'high':'medium',assigned_team:'',assigned_agent:''});
    await db.add('TicketMessage',{workspaceId:wid,ticketId:t.id,key:'customer'},{text:rq.message,author:cData.name||'Customer'});
    if(replayKey)await db.add('TicketInteraction',{workspaceId:wid,ticketId:t.id,key:replayKey},{digest:normalizedDigest});
    const job=await db.add('Job',{workspaceId:wid,ticketId:t.id,key:t.id},{stage:'CLASSIFYING',state:'pending',attempts:0,ctx});
    await event(db,wid,t.id,'Ticket received',{channel:rq.channel});
    return {job:job.id,ticket:t,access};
  });
}
export function matches(rule,c){
  const field=rule.field,value=String(rule.value??'').toLowerCase();
  const fields={intent:c.classification.intent,urgency:c.classification.urgency,sentiment:c.classification.sentiment,channel:c.request.channel,priority:c.decision.priority,human_requested:String(c.flags.human_requested)};
  return rule.enabled && (field==='always'||(Object.hasOwn(fields,field)&&String(fields[field]).toLowerCase()===value));
}
export async function enqueueEmail(db,w,t,kind,msg,enabled,applicable=true,key=kind){
  return db.add('EmailLog',{workspaceId:w.id,ticketId:t.id,key:t.id+'-'+key},{kind,...msg,provider:w.data.email_provider||'Resend',status:!applicable?'not_applicable':enabled?'pending':'not_sent',attempts:0});
}
async function finish(db,w,t,c,j){
  // Recheck cited passages under the persistence lock in case an editor changed approval during inference.
  for(const ref of c.kb.passages){
    const current=await db.one('KnowledgeArticle',{id:ref.kb_id,workspaceId:w.id});
    if(!current || current.data.status!=='APPROVED' || ref.excerpt!==current.data.content.slice(0,900)){
      c.ai_response.answer_supported=false;
      c.ai_response.validation_issues.push('KNOWLEDGE_CHANGED');
      break;
    }
  }
  const res=decide(c);Object.assign(c,res);
  const rules=(await db.list('AutomationRule',{workspaceId:w.id})).sort((a,b)=>a.data.priority-b.data.priority);
  for(const r of rules.filter(r=>matches(r.data,c))){
    if(r.data.action==='review'&&!c.decision.escalate){Object.assign(c.decision,{escalate:true,status:'WAITING_FOR_HUMAN',customer_text:c.decision.forward_message});c.decision.reasons.push('WORKSPACE_RULE');}
    if(r.data.action==='notify')await db.add('Notification',{workspaceId:w.id,ticketId:t.id},{text:r.data.name});
    if(r.data.action==='assign_team'&&!c.decision.reasons.some(x=>['SECURITY_INCIDENT','ACCOUNT_COMPROMISE','REFUND_REQUIRES_AUTHORIZATION','PAYMENT_DISPUTE'].includes(x)))c.decision.assigned_team=r.data.team;
    await db.add('AutomationExecution',{workspaceId:w.id,ticketId:t.id,ruleId:r.id,key:t.id+'-'+r.id},{name:r.data.name,action:r.data.action});
  }
  const d=c.decision;
  Object.assign(c.ticket,{status:d.status,escalation_reason:d.reasons.join(', '),assigned_team:d.assigned_team,response:d.customer_text,escalated:d.escalate,first_response_at:now(),interaction_count:t.data.interaction_count});
  const updated=await db.update('Ticket',t,c.ticket),ref={workspaceId:w.id,ticketId:t.id};
  await db.add('Classification',ref,c.classification);await db.add('AIResponse',ref,{...c.ai_response,passages:c.kb.passages,flags:c.flags});
  await db.add('TicketMessage',{...ref,key:'assistant'},{text:d.customer_text,author:d.escalate?'Support desk':'AI support agent'});
  if(d.escalate){await db.add('Escalation',ref,d);await db.add('Notification',ref,{text:t.key+' needs '+d.assigned_team+' review'});}
  const cust=await db.one('Customer',{id:t.customerId,workspaceId:w.id});
  if(cust.data.last_ticket_id===t.key)await db.update('Customer',cust,{last_intent:c.classification.intent,last_sentiment:c.classification.sentiment,last_priority:d.priority,last_summary:c.classification.summary,support_status:d.status,escalation_status:d.escalate?'escalated':'none'});
  const cfg=w.data;
  const applicable=c.request.channel==='email'&&!!c.request.email;
  const deliveryLog=await enqueueEmail(db,w,t,'customer',{to:c.request.email,subject:'Re: '+c.request.subject,body:d.customer_text},cfg.enable_email_delivery&&cfg.from_email,applicable);
  await db.update('Ticket',updated,{email_status:deliveryLog.data.status});
  if(d.escalate)await enqueueEmail(db,w,t,'escalation',{to:cfg.support_team_email,...escalationEmail(c)},cfg.enable_escalation_notification&&cfg.support_team_email&&cfg.from_email);
  await event(db,w.id,t.id,d.escalate?'Ticket escalated':'AI responded',{kb_hit:c.kb.hits>0,confidence:c.ai_response.confidence});
  await db.update('Job',j,{stage:'COMPLETED',state:'done',lease:null,ctx:null,finished:now()});
  return updated;
}
export async function processJob(wid,id,modelCall){
  const lease=randomUUID(),scope={id,workspaceId:wid};
  const claimed=await transaction(wid,async db=>{
    const j=await db.one('Job',scope);if(!j||['done','dead'].includes(j.data.state)||(j.data.lease&&Date.now()-j.data.leaseAt<240000))return false;
    await db.update('Job',j,{state:'running',lease,leaseAt:Date.now(),attempts:j.data.attempts+1});return true;
  });
  if(!claimed)return;
  let stage;
  try{
    while(true){
      const snap=await transaction(wid,async db=>{
        const j=await db.one('Job',scope);if(j.data.lease!==lease)return null;
        const w=await db.one('Workspace',{id:wid});return {j,info:await aiConfig(db,w),articles:j.data.stage==='KNOWLEDGE_RETRIEVAL'?(await db.list('KnowledgeArticle',{workspaceId:wid})).map(r=>({...r.data,kb_id:r.id})):[]};
      });
      if(!snap)return;
      const {j,info,articles}=snap,c=j.data.ctx;stage=j.data.stage;
      const input={subject:c.request.subject,message:c.request.message,language:c.request.language,product:c.request.product,channel:c.request.channel};
      let next,fail;
      const sensitive=c.flags.sensitive_pii||c.meta.injection_suspected;
      if(stage==='CLASSIFYING'){const out=sensitive?{ai_status:'fallback'}:await generate(info,0,input,modelCall);fail=out.error;c.classification=classify(c,out);next='KNOWLEDGE_RETRIEVAL';}
      if(stage==='KNOWLEDGE_RETRIEVAL'){c.kb=retrieve(c,articles);next='GENERATING_RESPONSE';}
      if(stage==='GENERATING_RESPONSE'){
        const out=c.kb.hits&&!sensitive?await generate(info,1,{...input,classification:c.classification,customer:{first_name:c.request.first_name,returning:!c.customer.is_new,open_count:c.customer.open_ticket_count},knowledge_base:c.kb.context},modelCall):{ai_status:'fallback'};
        fail=out.error;c.ai_response=validateReply(c,out);next='ESCALATION_CHECK';
      }
      const done=await transaction(wid,async db=>{
        const cur=await db.one('Job',scope);if(cur.data.lease!==lease)return true;
        if(fail)await db.add('ErrorLog',{workspaceId:wid,ticketId:j.ticketId},{execution_id:c.meta.execution_id,stage,code:'AI_FALLBACK',message:fail,recovery:'Human review',retry_count:info.retries});
        await event(db,wid,j.ticketId,stage);
        if(stage==='ESCALATION_CHECK'){await finish(db,await db.one('Workspace',{id:wid}),await db.one('Ticket',{id:j.ticketId,workspaceId:wid}),c,cur);return true;}
        if(!next)throw Error('Unknown processing stage');
        await db.update('Job',cur,{stage:next,ctx:c,leaseAt:Date.now()});return false;
      });if(done)return;
    }
  }catch(e){
    await transaction(wid,async db=>{
      const j=await db.one('Job',scope);if(j.data.lease!==lease)return;
      const dead=j.data.attempts>=3;
      await db.update('Job',j,{state:dead?'dead':'pending',lease:null,lastError:e.message});
      if(dead)await db.update('Ticket',await db.one('Ticket',{id:j.ticketId,workspaceId:wid}),{status:'FAILED'});
      await db.add('ErrorLog',{workspaceId:wid,ticketId:j.ticketId},{stage,code:'PROCESSING_ERROR',execution_id:j.data.ctx.meta.execution_id,message:e.message,retry_count:j.data.attempts,recovery:dead?'Manual retry':'Scheduled'});
    });throw e;
  }
}
export async function deliver(wid,id,send=sendEmail){
  const task=await transaction(wid,async db=>{
    const e=await db.one('EmailLog',{id,workspaceId:wid});if(!e||e.data.status!=='pending'||(e.data.nextAt||0)>Date.now())return;
    const w=await db.one('Workspace',{id:wid});
    const provider=w.data.email_provider||'Resend',i=await db.one('Integration',{workspaceId:wid,key:provider});
    await db.update('EmailLog',e,{status:'sending',attempts:e.data.attempts+1,started:Date.now()});return {w,i,e,provider};
  });if(!task)return;
  let receipt,error;
  try{receipt=await send(task.w.data,task.provider,task.i?.data,task.e.data,id);if(!receipt)throw Error('No provider acceptance');}
  catch(e){error=e.message;}
  await transaction(wid,async db=>{
    const e=await db.one('EmailLog',{id,workspaceId:wid}),status=error?(e.data.attempts>=3?'failed':'pending'):'sent';
    await db.update('EmailLog',e,{status,receipt,error,nextAt:Date.now()+15000*e.data.attempts});
    if(e.data.kind==='customer')await db.update('Ticket',await db.one('Ticket',{id:e.ticketId,workspaceId:wid}),{email_status:status});
    await event(db,wid,e.ticketId,error?'Email delivery failed':'Email accepted',{kind:e.data.kind});
    if(error)await db.add('ErrorLog',{workspaceId:wid,ticketId:e.ticketId},{stage:'NOTIFYING',code:'EMAIL_FAILED',message:error,retry_count:e.data.attempts});
  });
}

