import {transaction,optional} from '../db/store.mjs';
import {processJob,deliver} from './pipeline.mjs';
let queue,pumping=false,timer;
export const remoteQueue=()=>Boolean(process.env.REDIS_URL);
export async function redisConnection(){const {default:Redis}=await optional('ioredis');return new Redis(process.env.REDIS_URL,{maxRetriesPerRequest:null,connectTimeout:5000});}
export async function dispatch(wid,id){
  if(!remoteQueue())return processJob(wid,id);
  if(!queue){const {Queue}=await optional('bullmq');const {default:Redis}=await optional('ioredis');const producer=new Redis(process.env.REDIS_URL,{maxRetriesPerRequest:1,enableOfflineQueue:false,connectTimeout:3000});producer.on('error',()=>{});queue=new Queue('supportflow',{connection:producer});}
  const old=await queue.getJob(id);
  if(old && ['failed','completed'].includes(await old.getState()))await old.remove();
  await queue.add('process',{wid,id},{jobId:id,attempts:3,backoff:{type:'exponential',delay:2000},removeOnComplete:true,removeOnFail:200});
}
export async function sweep(){
  if(pumping)return;pumping=true;
  try{
    const workspaces=await transaction('sweep',db=>db.list('Workspace'));
    for(const w of workspaces){
      const tasks=await transaction(w.id,async db=>{
        const emails=await db.list('EmailLog',{workspaceId:w.id});
        for(const e of emails.filter(e=>e.data.status==='sending'&&Date.now()-e.data.started>300000))await db.update('EmailLog',e,{status:'uncertain',error:'Check provider receipt before manual retry.'});
        const rules=(await db.list('AutomationRule',{workspaceId:w.id})).filter(r=>r.data.enabled&&r.data.field==='unresolved_hours');
        if(rules.length){for(const t of await db.list('Ticket',{workspaceId:w.id})){
          if(['RESOLVED','CLOSED','PROCESSING','FAILED'].includes(t.data.status))continue;
          for(const r of rules){const key=t.id+'-'+r.id;if(Date.now()-Date.parse(t.updatedAt)<Number(r.data.value)*3600000||await db.one('AutomationExecution',{workspaceId:w.id,key}))continue;
            await db.add('Notification',{workspaceId:w.id,ticketId:t.id},{text:r.data.name+' · '+t.key});await db.add('AutomationExecution',{workspaceId:w.id,ticketId:t.id,ruleId:r.id,key},{name:r.data.name,action:'notify'});
          }
        }}
        return {jobs:(await db.list('Job',{workspaceId:w.id})).filter(j=>j.data.state==='pending'||j.data.state==='running'&&Date.now()-j.data.leaseAt>240000),emails:emails.filter(e=>e.data.status==='pending'&&(e.data.nextAt||0)<=Date.now())};
      });
      for(const j of tasks.jobs)await dispatch(w.id,j.id).catch(e=>console.error('Job retry:',e.message));
      for(const e of tasks.emails)await deliver(w.id,e.id);
    }
  }finally{pumping=false;}
}
export function schedule(){if(!timer){timer=setInterval(()=>sweep().catch(e=>console.error('Recovery:',e.message)),12000);timer.unref();}}

