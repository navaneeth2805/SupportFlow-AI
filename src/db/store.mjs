import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { tables } from './tables.mjs';
const productionDB = Boolean(process.env.DATABASE_URL);
let ready, tail = Promise.resolve();
export const postgres = productionDB;
export const optional = name => import(/* webpackIgnore: true */ name);
async function connect() {
  if (productionDB) {
    const { PrismaClient } = await optional('@prisma/client');
    return new PrismaClient();
  }
  const { DatabaseSync } = await import('node:sqlite');
  const file = resolve(process.env.DATA_DIR || 'data', 'supportflow.sqlite');
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='Workspace'").get()) {
    db.exec('BEGIN IMMEDIATE;'+readFileSync(resolve('src/db/local.sql'),'utf8')+'COMMIT;');
  }
  return db;
}
export const now = () => new Date().toISOString();
const q = x => '"'+x+'"';
function repository(raw) {
  function check(t,fields) {
    if (!Object.hasOwn(tables,t)) throw Error('Unknown table');
    for (const k of Object.keys(fields)) if (!['id','key','data','createdAt','updatedAt',...Object.keys(tables[t])].includes(k)) throw Error('Unknown column');
  }
  const sql = (s) => {let i=0; return productionDB ? s.replace(/\?/g,()=>'$'+(++i)) : s;};
  async function run(s,args,query=false) {
    if (productionDB) return query ? raw.$queryRawUnsafe(sql(s),...args) : raw.$executeRawUnsafe(sql(s),...args);
    const stmt=raw.prepare(s);
    return query ? stmt.all(...args) : stmt.run(...args);
  }
  const slot=k=>productionDB && k==='data'?'?::jsonb':productionDB&&(k==='id'||k.endsWith('Id'))?'?::uuid':'?';
  function where(obj) {return Object.keys(obj).map(k=>q(k)+' = '+slot(k)).join(' AND ')||'1=1';}
  async function list(t,fields={}) {
    check(t,fields);
    const rows=await run('SELECT * FROM '+q(t)+' WHERE '+where(fields)+' ORDER BY "createdAt" DESC,"id" DESC',Object.values(fields),true);
    return rows.map(r=>({...r,data:typeof r.data==='string'?JSON.parse(r.data):r.data}));
  }
  async function add(t,fields,data={}) {
    check(t,fields);
    const at=now(),row={id:randomUUID(),key:randomUUID(),...fields,data:JSON.stringify(data),createdAt:at,updatedAt:at};
    await run('INSERT INTO '+q(t)+' ('+Object.keys(row).map(q)+') VALUES ('+Object.keys(row).map(slot)+')',Object.values(row));
    return {...row,data};
  }
  async function update(t,row,patch) {
    const data={...row.data,...patch},at=now();check(t,{});
    await run('UPDATE '+q(t)+' SET "data"='+slot('data')+',"updatedAt"=? WHERE "id"='+slot('id'),[JSON.stringify(data),at,row.id]);
    return {...row,data,updatedAt:at};
  }
  async function remove(t,fields){check(t,fields);if(!Object.keys(fields).length)throw Error('Missing criteria');await run('DELETE FROM '+q(t)+' WHERE '+where(fields),Object.values(fields));}
  async function latest(t,workspaceId){
    check(t,{workspaceId});const rows=await run('SELECT MAX("updatedAt") AS stamp FROM '+q(t)+' WHERE "workspaceId"='+slot('workspaceId'),[workspaceId],true);return rows[0]?.stamp||'';
  }
  return {list,add,update,remove,latest,one:async(t,f)=>(await list(t,f))[0]};
}
export async function transaction(lock, fn) {
  const db=await (ready ||= connect());
  if (productionDB) return db.$transaction(async client=>{
    await client.$queryRawUnsafe('SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext($1))',lock);
    return fn(repository(client));
  },{timeout:30000,maxWait:15000});
  const work=tail.then(async()=>{
    db.exec('BEGIN IMMEDIATE');
    try {const result=await fn(repository(db)); db.exec('COMMIT');return result;}
    catch(err){db.exec('ROLLBACK');throw err;}
  });
  tail=work.catch(()=>{});
  return work;
}

