import {transaction,now,postgres} from '../db/store.mjs';
import {admin,manager,roles,requireThat,str,email,hashPassword,token,digest,seal} from './security.mjs';
import {newWorkspace} from './auth.mjs';
import {audit,event,enqueueEmail} from './pipeline.mjs';
import {providerNames} from './providers.mjs';
import {contracts} from '../engine/contracts.mjs';
import {validateReply} from '../engine/validateReply.mjs';
export const statuses=['OPEN','WAITING_FOR_HUMAN','AI_RESPONDED','WAITING_FOR_CUSTOMER','RESOLVED','CLOSED'];
const priorities=['low','medium','high','critical'];
const names={tickets:'Ticket',customers:'Customer',messages:'TicketMessage',interactions:'TicketInteraction',notes:'InternalNote',knowledge:'KnowledgeArticle',versions:'KnowledgeArticleVersion',classifications:'Classification',responses:'AIResponse',escalations:'Escalation',teams:'Team',agents:'Agent',rules:'AutomationRule',executions:'AutomationExecution',events:'AnalyticsEvent',feedback:'CustomerFeedback',notifications:'Notification',emails:'EmailLog',audit:'AuditLog',errors:'ErrorLog',jobs:'Job',integrations:'Integration'};
function exposed(table,r){
  let {secret,password,accessHash,ctx,lease, ...data}=r.data;
  if(table==='Integration')data.configured=!!secret||r.key==='S3'&&!!process.env.S3_BUCKET;
  return {...data,id:r.id,key:r.key,ticketId:r.ticketId,customerId:r.customerId,articleId:r.articleId,userId:r.userId,createdAt:r.createdAt,updatedAt:r.updatedAt};
}
export async function snapshot(v){
  return transaction(v.wid,async db=>{
    const f={workspaceId:v.wid},w=await db.one('Workspace',{id:v.wid});const out={};
    for(const [k,t] of Object.entries(names)){out[k]=(!manager(v.role)&&['audit','errors','integrations'].includes(k))?[]:(await db.list(t,f)).map(r=>exposed(t,r));}
    const member=await db.list('WorkspaceMember',{userId:v.uid}),spaces=[];
    for(const m of member){const ws=await db.one('Workspace',{id:m.workspaceId});spaces.push({id:ws.id,name:ws.data.company_name});}
    const widget=await db.one('ChatWidgetConfiguration',{...f,key:'widget'}),hook=await db.one('WebhookConfiguration',{...f,key:'intake'});
    return {...out,me:{name:v.name,uid:v.uid,email:v.email,role:v.role},workspace:{id:w.id,...w.data},spaces,widget:widget.data,apiConfigured:!!hook,storage:postgres?'PostgreSQL':'SQLite',queue:process.env.REDIS_URL?'Redis / BullMQ':'Local worker'};
  });
}
const value=(b,k,max)=>str(b[k],max);
const need=(x,s)=>requireThat(x,400,s);
const pick=(v,arr,label)=>{need(arr.includes(v),'Invalid '+label);return v;};
function number(x,min,max){const n=Number(x);need(x!==''&&Number.isFinite(n)&&n>=min&&n<=max,'Value must be between '+min+' and '+max+'.');return n;}
export async function mutate(v,b){
  const action=b.action;const f={workspaceId:v.wid};
  if(action==='space.create'){
    return transaction('identity',async db=>{const w=await newWorkspace(db,await db.one('User',{id:v.uid}),b.name);return {workspace:w.id};});
  }
  if(action==='space.switch')return transaction('identity',async db=>{
    requireThat(await db.one('WorkspaceMember',{workspaceId:b.id,userId:v.uid}),403,'Workspace access denied.');
    const s=token();await db.remove('Session',{id:v.session,userId:v.uid});await db.add('Session',{workspaceId:b.id,userId:v.uid,key:digest(s)},{expires:Date.now()+43200000});return {sessionToken:s};
  });
  requireThat(v.role!=='Read Only',403,'Write permission required.');
  const needsAdmin=['settings','widget','credential','key.rotate','agent.add','agent.role','sessions.revoke'];
  if(needsAdmin.includes(action))requireThat(admin(v.role),403,'Administrator permission required.');
  if(['article','rule','team','email.retry','job.retry','customer.note'].includes(action))requireThat(manager(v.role),403,'Manager permission required.');
  return transaction(v.wid,async db=>{
    const w=await db.one('Workspace',{id:v.wid});
    async function get(t,id){const r=await db.one(t,{...f,id});requireThat(r,404,'Record not found.');return r;}
    async function save(t,id,data,fields={}){return id?db.update(t,await get(t,id),data):db.add(t,{...f,...fields},data);}
    let target=b.id||'',out={};
    if(action==='sessions.revoke'){
      for(const session of await db.list('Session',{userId:v.uid}))if(session.id!==v.session)await db.remove('Session',{id:session.id,userId:v.uid});
    }else if(action==='article'){
      const title=value(b,'title',180),content=value(b,'content',25000);need(title&&content,'Title and content required.');
      const prior=b.id?await get('KnowledgeArticle',b.id):null;
      const data={title,content,keywords:value(b,'keywords',500),category:value(b,'category',100)||'GENERAL_QUESTION',source:value(b,'source',500)||title,status:pick(b.status,['DRAFT','APPROVED','ARCHIVED'],'article status'),version:(prior?.data.version||0)+1,created_by:prior?.data.created_by||v.name,updated_by:v.name};
      const a=await save('KnowledgeArticle',b.id,data);await db.add('KnowledgeArticleVersion',{...f,articleId:a.id},data);
      await db.remove('KnowledgePassage',{...f,articleId:a.id});if(data.status==='APPROVED')await db.add('KnowledgePassage',{...f,articleId:a.id},{excerpt:content.slice(0,900),source:data.source});target=a.id;
    }else if(action==='team'){
      const name=value(b,'name',90);need(name,'Team name required.');need(!await db.one('Team',{...f,key:name}),'Team already exists.');await db.add('Team',{...f,key:name},{name});target=name;
    }else if(action==='agent.add'){
      const addr=value(b,'email',254).toLowerCase(),name=value(b,'name',100);need(email(addr)&&name,'Name and valid email required.');
      const role=pick(b.role,roles.slice(v.role==='Super Admin'?1:2),'role');need(await db.one('Team',{...f,key:b.team}),'Choose an existing team.');
      need(!await db.one('User',{key:addr}),'This email already has an account. Use a new agent email.');
      const u=await db.add('User',{key:addr},{name,password:await hashPassword(b.password)});
      await db.add('WorkspaceMember',{...f,key:u.id,userId:u.id},{role});await db.add('Agent',{...f,key:u.id,userId:u.id},{role,name,email:addr,team:b.team});target=addr;
    }else if(action==='agent.role'){
      const a=await get('Agent',b.id);need(a.userId!==v.uid&&a.data.role!=='Super Admin'&&(v.role==='Super Admin'||!admin(a.data.role)),'This role cannot be changed.');
      const role=pick(b.role,roles.slice(v.role==='Super Admin'?1:2),'role');await db.update('Agent',a,{role});await db.update('WorkspaceMember',await db.one('WorkspaceMember',{...f,userId:a.userId}),{role});
    }else if(action==='settings'){
      const settings={};for(const k of ['company_name','language','timezone','default_team','security_team','billing_team','from_email','support_team_email'])if(k in b)settings[k]=value(b,k,254);
      if('logo'in b){
        const logo=b.logo;
        if(logo==='')settings.logo='';
        else{
          const match=typeof logo==='string'&&/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(logo);
          need(match&&logo.length<=44000,'Choose a PNG or JPEG logo under 32 KB.');
          const bytes=Buffer.from(match[2],'base64');
          need(bytes.length<32768&&(match[1]==='png'?bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a':bytes.subarray(0,3).toString('hex')==='ffd8ff'),'Invalid logo image.');
          settings.logo=logo;
        }
      }
      if('company_name'in settings)need(settings.company_name,'Company name required.');
      for(const k of ['from_email','support_team_email'])if(settings[k])need(email(settings[k]),'Invalid sender or support address.');
      for(const k of ['default_team','security_team','billing_team'])if(k in settings)need(await db.one('Team',{...f,key:settings[k]}),'Choose an existing team.');
      for(const [k,min,max] of [['confidence_threshold',0.01,1],['duplicate_window_minutes',1,1440],['max_message_length',2,20000],['retries',0,3],['max_tokens',100,5000],['temperature',0,1]])if(k in b)settings[k]=number(b[k],min,max);
      for(const k of ['enable_email_delivery','enable_escalation_notification'])if(k in b)settings[k]=b[k]===true;
      if(b.provider)settings.provider=pick(b.provider,providerNames.slice(0,3),'AI provider');
      if(b.email_provider)settings.email_provider=pick(b.email_provider,['Resend','SMTP'],'email provider');
      await db.update('Workspace',w,settings);
    }else if(action==='widget'){
      const r=await db.one('ChatWidgetConfiguration',{...f,key:'widget'});need(Array.isArray(b.allowedOrigins),'Origins must be a list.');
      const allowedOrigins=b.allowedOrigins.map(x=>{let u;try{u=new URL(x);}catch{}need(u&&['http:','https:'].includes(u.protocol)&&u.origin===x,'Use exact origins, such as https://example.com');return x;});
      need(/^#[0-9a-f]{6}$/i.test(b.color),'Use a six-digit brand color.');await db.update('ChatWidgetConfiguration',r,{allowedOrigins,welcome:value(b,'welcome',180),position:pick(b.position,['left','right'],'position'),color:b.color});
    }else if(action==='key.rotate'){
      const secret=token(),r=await db.one('WebhookConfiguration',{...f,key:'intake'});await save('WebhookConfiguration',r?.id,{hash:digest(secret)},{key:'intake'});out={key:secret};
    }else if(action==='credential'){
      const key=pick(b.provider,providerNames,'integration'),r=await db.one('Integration',{...f,key});
      const d={model:value(b,'model',120)||r?.data.model||({Anthropic:'claude-sonnet-5',OpenAI:'gpt-4o-mini',Gemini:'gemini-2.5-flash'}[key]||''),status:'Configuration required',host:value(b,'host',200)||r?.data.host,port:b.port?number(b.port,1,65535):r?.data.port,username:value(b,'username',254)||r?.data.username};
      if(b.secret)d.secret=seal(value(b,'secret',4000));await save('Integration',r?.id,d,{key});target=key;
    }else if(action==='rule'){
      const field=pick(b.field,['always','intent','urgency','sentiment','channel','priority','human_requested','unresolved_hours'],'condition');
      const ruleAction=pick(b.ruleAction,['review','notify','assign_team'],'rule action');if(ruleAction==='assign_team')need(await db.one('Team',{...f,key:b.team}),'Choose a team.');
      if(field==='unresolved_hours'){number(b.value,1,8760);need(ruleAction==='notify','Overdue rules notify managers.');}
      need(value(b,'name',120),'Rule name required.');await save('AutomationRule',b.id,{name:value(b,'name',120),field,value:value(b,'value',100),action:ruleAction,team:value(b,'team',90),priority:number(b.priority||10,1,1000),enabled:b.enabled===true});
    }else if(action==='ticket'){
      const t=await get('Ticket',b.id);need(!['PROCESSING','FAILED'].includes(t.data.status),'Wait for processing or recover this ticket.');
      const patch={},ref={...f,ticketId:t.id},op=b.op,body=value(b,'text',10000);
      if(op==='assign'){need(await db.one('Team',{...f,key:b.team}),'Unknown team.');if(b.agent)need(await db.one('Agent',{...f,userId:b.agent}),'Unknown agent.');Object.assign(patch,{assigned_team:b.team,assigned_agent:b.agent||''});}
      else if(op==='status'){patch.status=pick(b.status,statuses,'ticket status');patch.resolved_at=['RESOLVED','CLOSED'].includes(b.status)?t.data.resolved_at||now():'';if(body)await db.add('InternalNote',ref,{text:body,author:v.name});}
      else if(op==='priority')patch.priority=pick(b.priority,priorities,'priority');
      else if(op==='note'){need(body,'Note required.');await db.add('InternalNote',ref,{text:body,author:v.name});}
      else if(op==='draft'){need(body,'Draft required.');patch.draft=body;}
      else if(op==='reply'||op==='request'){
        need(body,'Reply required.');need(!validateReply({}, {output:{response:body}}).validation_issues.length,'Edit the reply to remove unsafe content or shorten it.');
        const m=await db.add('TicketMessage',{...ref,key:'agent'},{text:body,author:v.name});Object.assign(patch,{draft:'',status:op==='request'?'WAITING_FOR_CUSTOMER':'OPEN'});
        await enqueueEmail(db,w,t,'agent',{to:t.data.customer_email,subject:'Re: '+t.data.subject,body},w.data.enable_email_delivery&&w.data.from_email,t.data.channel==='email'&&!!t.data.customer_email,m.id);
      }else if(op==='label')patch.verified_intent=pick(b.intent,contracts[0].properties.intent.enum,'verified intent');
      else need(false,'Unknown ticket action.');
      await db.update('Ticket',t,patch);await event(db,v.wid,t.id,'Agent '+op,{actor:v.name,...patch,draft:undefined});
    }else if(action==='customer.note'){
      const c=await get('Customer',b.id);need(value(b,'text',2000),'Note required.');await db.update('Customer',c,{notes:[...(c.data.notes||[]),{text:value(b,'text',2000),author:v.name,at:now()}]});
    }else if(action==='job.retry'){
      const j=await get('Job',b.id);need(j.data.state==='dead','Only failed jobs can be recovered.');await db.update('Job',j,{state:'pending',lease:null,attempts:0});await db.update('Ticket',await get('Ticket',j.ticketId),{status:'PROCESSING'});
    }else if(action==='email.retry'){
      const e=await get('EmailLog',b.id);need(['uncertain','failed'].includes(e.data.status),'Only failed or uncertain deliveries may be retried.');await db.update('EmailLog',e,{status:'pending',attempts:0,nextAt:0});
    }else need(false,'Unknown command.');
    await audit(db,v.wid,v.name,action+(b.op?' / '+b.op:''),target);return out;
  });
}

