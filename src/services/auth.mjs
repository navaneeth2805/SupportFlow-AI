import {transaction,now} from '../db/store.mjs';
import {token,digest,hashPassword,verifyPassword,requireThat,str,email,roles} from './security.mjs';
import {defaults} from '../engine/contracts.mjs';
import {audit} from './pipeline.mjs';
export const cookie=(s,seconds=43200)=>'sf_session='+s+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+seconds+(process.env.PUBLIC_HTTPS==='1'?'; Secure':'');
export const cookieToken=req=>(req.headers.get('cookie')||'').match(/(?:^|;\s*)sf_session=([a-f0-9]{64})(?:;|$)/)?.[1]||'';
export async function viewer(req){
  const s=cookieToken(req);if(!s)return null;
  return transaction('auth-read',async db=>{
    const session=await db.one('Session',{key:digest(s)});if(!session||session.data.expires<=Date.now())return null;
    const member=await db.one('WorkspaceMember',{workspaceId:session.workspaceId,userId:session.userId});if(!member)return null;
    const user=await db.one('User',{id:session.userId});return {wid:session.workspaceId,uid:user.id,name:user.data.name,email:user.key,role:member.data.role,session:session.id};
  });
}
export async function newWorkspace(db,user,name){
  requireThat(str(name,100),400,'Workspace name required.');
  const w=await db.add('Workspace',{},{...defaults,company_name:str(name,100),provider:'Anthropic',model:'claude-sonnet-5',email_provider:'Resend',timezone:'UTC',language:'English',retries:1,temperature:0.2,max_tokens:1500});
  await db.add('WorkspaceMember',{workspaceId:w.id,userId:user.id,key:user.id},{role:'Super Admin'});
  await db.add('Agent',{workspaceId:w.id,userId:user.id,key:user.id},{name:user.data.name,email:user.key,role:'Super Admin',team:'Support'});
  for(const team of ['Support','Security','Billing'])await db.add('Team',{workspaceId:w.id,key:team},{name:team});
  await db.add('ChatWidgetConfiguration',{workspaceId:w.id,key:'widget'},{allowedOrigins:[],color:'#7c5cff',welcome:'How can we help?',position:'right'});
  await audit(db,w.id,user.data.name,'Workspace created',w.data.company_name);return w;
}
export async function authenticate(kind,b){
  const addr=str(b.email,254).toLowerCase();requireThat(email(addr),400,'Enter a valid email address.');
  const pass=kind==='register'?await hashPassword(b.password):null;
  return transaction('identity',async db=>{
    let user=await db.one('User',{key:addr}),wid;
    if(kind==='register'){
      requireThat(!user,409,'This email already has an account.');requireThat(str(b.name,100),400,'Name required.');
      user=await db.add('User',{key:addr},{name:str(b.name,100),password:pass});wid=(await newWorkspace(db,user,b.workspace)).id;
    }else{
      requireThat(user&&await verifyPassword(b.password,user.data.password),401,'Email or password is incorrect.');
      wid=(await db.list('WorkspaceMember',{userId:user.id}))[0]?.workspaceId;requireThat(wid,403,'No workspace membership.');
    }
    const s=token();await db.add('Session',{workspaceId:wid,userId:user.id,key:digest(s)},{expires:Date.now()+43200000});return {cookie:cookie(s),workspace:wid};
  });
}

