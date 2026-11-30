import {randomBytes,scrypt as derive,timingSafeEqual,createHash,createCipheriv,createDecipheriv} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const scrypt=promisify(derive);
export class HttpError extends Error {constructor(status,message,details){super(message);this.status=status;this.details=details;}}
export function requireThat(test,status,message){if(!test) throw new HttpError(status,message);}
export const token=()=>randomBytes(32).toString('hex');
export const digest=s=>createHash('sha256').update(s).digest('hex');
export function equal(a,b){return typeof a==='string' && typeof b==='string' && timingSafeEqual(Buffer.from(digest(a)),Buffer.from(digest(b)));}
export async function hashPassword(p){requireThat(typeof p==='string'&&p.length>=12&&p.length<=200,400,'Use a password between 12 and 200 characters.');const salt=randomBytes(16).toString('hex');return salt+':'+(await scrypt(p,salt,64)).toString('hex');}
export async function verifyPassword(p,h){if(typeof p!=='string'||p.length>200)return false;const [s,k]=h.split(':');return equal((await scrypt(p,s,64)).toString('hex'),k);}
function masterKey(){
  if(process.env.APP_SECRET){requireThat(process.env.APP_SECRET.length>=32,500,'Set a strong APP_SECRET.');return createHash('sha256').update(process.env.APP_SECRET).digest();}
  requireThat(!process.env.DATABASE_URL && process.env.PUBLIC_HTTPS!=='1',500,'APP_SECRET is required.');
  const dir=resolve(process.env.DATA_DIR||'data');mkdirSync(dir,{recursive:true,mode:0o700});
  const file=resolve(dir,'local.key');
  try{writeFileSync(file,randomBytes(32),{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST')throw e;}
  return readFileSync(file);
}
export function seal(s){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',masterKey(),iv),body=Buffer.concat([c.update(s,'utf8'),c.final()]);return [iv,c.getAuthTag(),body].map(x=>x.toString('base64')).join('.');}
export function open(s){const [iv,tag,data]=s.split('.').map(x=>Buffer.from(x,'base64'));const d=createDecipheriv('aes-256-gcm',masterKey(),iv);d.setAuthTag(tag);return Buffer.concat([d.update(data),d.final()]).toString('utf8');}
const limits=new Map();
export function rate(key,max,window=60000){const t=Date.now();if(limits.size>5000)for(const [k,v] of limits)if(v.until<t)limits.delete(k);let slot=limits.get(key);if(!slot||slot.until<t){slot={n:0,until:t+window};limits.set(key,slot);}requireThat(++slot.n<=max,429,'Too many requests. Try again later.');}
export function str(x,max=200){return typeof x==='string'?x.trim().slice(0,max):'';}
export const email=s=>typeof s==='string'&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s)&&s.length<=254;
export const roles=['Super Admin','Admin','Support Manager','Support Agent','Read Only'];
export const admin=r=>roles.indexOf(r)>=0&&roles.indexOf(r)<=1;
export const manager=r=>admin(r)||r==='Support Manager';

