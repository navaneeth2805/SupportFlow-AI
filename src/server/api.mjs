import {receiptStatus,intakeKey} from './intake.ts';
import {transaction,now,postgres} from '../db/store.mjs';
import {viewer,authenticate,cookie,cookieToken} from '../services/auth.mjs';
import {requireThat,HttpError,digest,equal,rate,str,admin} from '../services/security.mjs';
import {snapshot,mutate} from '../services/workspace.mjs';
import {intake,publicResult,audit} from '../services/pipeline.mjs';
import {dispatch,schedule,redisConnection,remoteQueue} from '../services/queue.mjs';
import {testConnection,aiConfig,generate,providerNames} from '../services/providers.mjs';
import {retrieve} from '../engine/retrieve.mjs';
import {validateReply} from '../engine/validateReply.mjs';
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff',...headers}});
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
async function body(req){requireThat(req.headers.get('content-type')?.includes('application/json'),415,'Use application/json.');let b;try{b=await req.json();}catch{throw new HttpError(400,'Invalid JSON.');}requireThat(b&&typeof b==='object'&&!Array.isArray(b),400,'Expected a JSON object.');return b;}
async function widget(wid,origin,base){
  requireThat(uuid(wid),404,'Unknown workspace.');
  const w=await transaction(wid,db=>db.one('ChatWidgetConfiguration',{workspaceId:wid,key:'widget'}));
  requireThat(w&&origin&&(w.data.allowedOrigins.includes(origin)||origin===base),403,'This website is not enabled for this widget.');return w;
}
export async function api(req,ip='local'){
  const url=new URL(req.url),p=url.pathname.replace(/\/$/,''),q=url.searchParams,origin=req.headers.get('origin'),method=req.method,base=process.env.APP_ORIGIN||url.origin;
  let cors={};
  try{
    if(!remoteQueue())schedule();
    if(p==='/api/health')return json({service:'SupportFlow AI',status:'up'});
    if(p.startsWith('/api/widget/')){
      const wid=q.get('workspace'),actualOrigin=origin||((req.headers.get('sec-fetch-site')==='same-origin')?base:null);
      const wc=await widget(wid,actualOrigin,base);cors={'access-control-allow-origin':actualOrigin,'vary':'Origin','access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'content-type, authorization'};
      if(method==='OPTIONS')return new Response(null,{status:204,headers:cors});
      rate('widget-'+wid+'-'+ip,50);
      if(p.endsWith('/config')&&method==='GET')return json({color:wc.data.color,welcome:wc.data.welcome,position:wc.data.position},200,cors);
      if(p.endsWith('/tickets')&&method==='POST')return await submit(wid,{...await body(req),channel:'chat'},cors);
      if(p.endsWith('/conversation')){
        const input=method==='POST'?await body(req):{},ref=q.get('ticket'),key=req.headers.get('authorization')?.replace(/^Bearer /,'')||'';
        return json(await transaction(wid,async db=>{
          const t=await db.one('Ticket',{workspaceId:wid,key:ref});requireThat(t&&equal(t.data.accessHash,digest(key)),403,'Invalid conversation link.');
          const f={workspaceId:wid,ticketId:t.id};
          if(method==='POST'){
            if(input.rating!==undefined){requireThat([1,2,3,4,5].includes(input.rating),400,'Choose a score from 1 to 5.');
              const prior=await db.one('CustomerFeedback',f),data={rating:input.rating,comment:str(input.comment,1200),agent_rating:[1,2,3,4,5].includes(input.agent_rating)?input.agent_rating:null,ai_rating:[1,2,3,4,5].includes(input.ai_rating)?input.ai_rating:null};if(prior)await db.update('CustomerFeedback',prior,data);else await db.add('CustomerFeedback',f,data);
            }else{const text=str(input.message,4000);requireThat(text,400,'Message required.');requireThat(!['PROCESSING','FAILED'].includes(t.data.status),409,'Ticket processing is in progress.');await db.add('TicketMessage',{...f,key:'customer'},{text,author:'Customer'});await db.update('Ticket',t,{status:'WAITING_FOR_HUMAN',resolved_at:'',interaction_count:t.data.interaction_count+1});await db.add('Notification',f,{text:t.key+' has a new customer reply'});}
          }else requireThat(method==='GET',405,'Method not supported.');
          return {ticket_id:t.key,status:(await db.one('Ticket',{id:t.id,workspaceId:wid})).data.status,messages:(await db.list('TicketMessage',f)).reverse().map(m=>({author:m.data.author,text:m.data.text,at:m.createdAt}))};
        }),200,cors);
      }
      throw new HttpError(404,'Unknown widget route.');
    }
    if(method!=='GET'&&origin)requireThat(origin===base,403,'Origin is not allowed.');
    if(p==='/api/register'||p==='/api/login'){
      requireThat(method==='POST',405,'POST required.');rate('auth-'+ip,25,600000);
      const r=await authenticate(p.split('/').pop(),await body(req));return json({workspace:r.workspace},200,{'set-cookie':r.cookie});
    }
    if((['/api/v1/support/tickets','/api/v1/webhooks/customer-support'].includes(p)||/^\/api\/v1\/support\/tickets\/SUP-[A-Z0-9-]+$/.test(p))){
      requireThat(method==='POST'||method==='GET',405,'Unsupported method.');rate('intake-'+ip,90);const wid=req.headers.get('x-workspace-id'),key=req.headers.get('authorization')?.replace(/^Bearer /,'')||'';
      requireThat(uuid(wid),401,'Workspace ID and bearer key required.');const hook=await transaction(wid,db=>db.one('WebhookConfiguration',{workspaceId:wid,key:'intake'}));requireThat(hook&&equal(hook.data.hash,digest(key)),401,'Invalid intake credentials.');
      if(method==='GET'){const t=await transaction(wid,db=>db.one('Ticket',{workspaceId:wid,key:p.split('/').pop()}));requireThat(t,404,'Ticket not found.');const result=publicResult(t);return json(result,receiptStatus(result));}
      const rawKey=req.headers.get('idempotency-key'),keyValue=intakeKey(rawKey);requireThat(!rawKey||keyValue,400,'Invalid Idempotency-Key.');
      return await submit(wid,await body(req),{},keyValue);
    }
    const v=await viewer(req);requireThat(v,401,'Sign in to continue.');
    if(p==='/api/state'&&method==='GET')return json(await snapshot(v));
    if(p==='/api/stream'&&method==='GET'){
      let timer;const stream=new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode('retry: 6000\n\n'));let last='';
        const tick=async()=>{try{if(!await viewer(req)){clearInterval(timer);controller.close();return;}const cursor=await transaction(v.wid,async db=>(await Promise.all(['AuditLog','AnalyticsEvent','Ticket','CustomerFeedback','EmailLog','Notification'].map(t=>db.latest(t,v.wid)))).join('/'));
          controller.enqueue(new TextEncoder().encode(cursor!==last?'data: '+JSON.stringify({changed:true})+'\n\n':': keepalive\n\n'));last=cursor;}catch{clearInterval(timer);try{controller.close();}catch{}}};timer=setInterval(tick,5000);timer.unref();},cancel(){clearInterval(timer);}});
      return new Response(stream,{headers:{'content-type':'text/event-stream','cache-control':'no-cache','x-accel-buffering':'no'}});
    }
    requireThat(method==='POST',405,'POST required.');rate('agent-'+v.uid,180);
    const b=await body(req);
    if(p==='/api/logout'){await transaction('auth-read',db=>db.remove('Session',{key:digest(cookieToken(req))}));return json({ok:true},200,{'set-cookie':cookie('',0)});}
    if(p==='/api/tickets'){requireThat(v.role!=='Read Only',403,'Write permission required.');return await submit(v.wid,b,{});}
    if(p==='/api/command'){if(b.id)requireThat(uuid(b.id),400,'Invalid record identifier.');const r=await mutate(v,b);return r.sessionToken?json({ok:true},200,{'set-cookie':cookie(r.sessionToken)}):json({ok:true,...r});}
    if(p==='/api/test'){
      requireThat(admin(v.role),403,'Administrator required.');rate('test-'+v.uid,12);
      const name=b.provider;requireThat([...providerNames,'Database','Queue','Storage'].includes(name),400,'Unknown integration.');
      const f={workspaceId:v.wid,key:name};const r=await transaction(v.wid,db=>db.one('Integration',f));
      let error;try{
        if(name==='Database')await transaction(v.wid,db=>db.one('Workspace',{id:v.wid}));
        else if(name==='Queue'){requireThat(remoteQueue(),400,'REDIS_URL is not configured. Local processing is active.');const redis=await redisConnection();try{await Promise.race([redis.ping(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Redis timed out')),5000))]);}finally{redis.disconnect();}}
        else if(name==='Storage'){const {access}=await import('node:fs/promises');await access(process.env.DATA_DIR||'data',6);}
        else await testConnection(name,r?.data);
      }catch(e){error=e.message;}
      await transaction(v.wid,async db=>{const rec=await db.one('Integration',f),data={status:error?'Disconnected':'Connected',error:error||'',lastTest:now(),...(!error?{lastSuccess:now()}:{})};if(rec)await db.update('Integration',rec,data);else await db.add('Integration',f,data);await audit(db,v.wid,v.name,'Connection tested',name);});return json({ok:!error,message:error||'Connection verified.'});
    }
    if(p==='/api/studio'){
      requireThat(v.role!=='Read Only'&&uuid(b.id),403,'Agent permission required.');rate('studio-'+v.uid,15);
      const data=await transaction(v.wid,async db=>{
        const t=await db.one('Ticket',{workspaceId:v.wid,id:b.id});requireThat(t,404,'Unknown ticket.');const c=await db.one('Classification',{workspaceId:v.wid,ticketId:t.id});requireThat(c,409,'Ticket is still processing.');
        const articles=(await db.list('KnowledgeArticle',{workspaceId:v.wid})).map(a=>({...a.data,kb_id:a.id}));const kb=retrieve({request:t.data,classification:c.data},articles);
        requireThat(kb.hits&&!t.data.injection_suspected&&!t.data.escalation_reason?.includes('SENSITIVE_PERSONAL_INFORMATION'),422,'A safe request and matching approved knowledge are required.');
        const i=await aiConfig(db,await db.one('Workspace',{id:v.wid}));requireThat(i.key,409,'Configure an AI provider first.');
        return {info:i,input:{message:t.data.original_message,language:str(b.language,40)||t.data.language,editing_task:['Regenerate','Shorten','Professional tone','Translate'].includes(b.mode)?b.mode:'Regenerate',draft:str(b.text,1200),classification:c.data,knowledge_base:kb.context}};
      });
      const out=await generate(data.info,1,data.input),reply=validateReply({},out);requireThat(out.output&&!reply.validation_issues.length&&reply.answer_supported,422,'A supported draft could not be generated.');return json({draft:reply.response,confidence:reply.confidence});
    }
    return json({error:'Route not found'},404);
  }catch(e){const status=e.status||500;if(status===500)console.error('Request error:',e.message);return json({success:false,error:status===400?'VALIDATION_ERROR':status===500?'PROCESSING_ERROR':'REQUEST_ERROR',message:status===500?'Unable to complete this operation.':e.message,details:e.details},status,cors);}
}
async function submit(wid,input,headers,idempotencyKey=null){
  const r=await intake(wid,input,idempotencyKey);if(r.replay)return json(r.replay,receiptStatus(r.replay),headers);if(r.invalid)return json({success:false,error:'VALIDATION_ERROR',message:'Invalid customer support request',details:r.invalid},400,headers);
  if(r.duplicate)return json(r.duplicate,200,headers);
  try{await dispatch(wid,r.job);}catch(e){console.error('Ticket queued for recovery:',e.message);}
  const t=await transaction(wid,db=>db.one('Ticket',{id:r.ticket.id,workspaceId:wid}));return json({...publicResult(t),conversation_token:r.access},receiptStatus(publicResult(t)),headers);
}

