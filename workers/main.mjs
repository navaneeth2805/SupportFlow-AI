import {optional} from '../src/db/store.mjs';
import {schedule,sweep,redisConnection,remoteQueue} from '../src/services/queue.mjs';
import {processJob} from '../src/services/pipeline.mjs';
if(remoteQueue()){const {Worker}=await optional('bullmq');const worker=new Worker('supportflow',job=>processJob(job.data.wid,job.data.id),{connection:await redisConnection(),concurrency:4});worker.on('error',e=>console.error(e.message));}
schedule();await sweep();setInterval(()=>{},60000);

