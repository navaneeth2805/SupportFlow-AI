import {transaction} from '../src/db/store.mjs';
const [wid,days,apply]=process.argv.slice(2),age=Number(days);
if(!/^[0-9a-f-]{36}$/i.test(wid||'')||!Number.isInteger(age)||age<1||age>3650||apply&&apply!=='--apply')throw Error('Usage: node scripts/retention.mjs WORKSPACE_UUID DAYS [--apply]');
await transaction(wid,async db=>{
 const w=await db.one('Workspace',{id:wid});if(!w)throw Error('Workspace not found.');
 const cutoff=Date.now()-age*86400000;
 const tickets=(await db.list('Ticket',{workspaceId:wid})).filter(t=>['RESOLVED','CLOSED'].includes(t.data.status)&&Date.parse(t.updatedAt)<cutoff);
 console.log(JSON.stringify({workspace:w.data.company_name,eligibleClosedTickets:tickets.length,days:age,mode:apply?'apply':'preview'}));
 if(!apply)return;
 for(const t of tickets)await db.remove('Ticket',{workspaceId:wid,id:t.id});
 for(const c of await db.list('Customer',{workspaceId:wid})){
   const remaining=await db.list('Ticket',{workspaceId:wid,customerId:c.id});
   if(!remaining.length&&Date.parse(c.updatedAt)<cutoff)await db.remove('Customer',{workspaceId:wid,id:c.id});
   else if(remaining.length!==c.data.total_tickets)await db.update('Customer',c,{total_tickets:remaining.length,last_ticket_id:remaining[0]?.key||''});
 }
 await db.add('AuditLog',{workspaceId:wid,key:'Retention applied'},{actor:'Server operator',target:tickets.length+' expired closed tickets'});
});

