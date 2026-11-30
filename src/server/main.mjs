import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {Readable} from 'node:stream';
import {api} from './api.mjs';
import {schedule,remoteQueue} from '../services/queue.mjs';
const port=Number(process.env.PORT||4310),host=process.env.BIND_HOST||'127.0.0.1';
const files={'/':['public/local.html','text/html'],'/style.css':['public/style.css','text/css'],'/local-app.js':['public/local-app.js','text/javascript'],'/support-widget.js':['public/support-widget.js','text/javascript']};
export function createServer(){return http.createServer(async(req,res)=>{
 try{
  const base=process.env.APP_ORIGIN||'http://'+(req.headers.host||'127.0.0.1:'+port);
  const url=new URL(req.url,base);const method=req.method||'GET';
  if(!url.pathname.startsWith('/api/')){
    const file=Object.hasOwn(files,url.pathname)&&files[url.pathname];if(!file||method!=='GET'){res.writeHead(404);return res.end();}
    const data=await readFile(resolve(file[0]));res.writeHead(200,{'content-type':file[1]+'; charset=utf-8','x-content-type-options':'nosniff','referrer-policy':'same-origin',...(url.pathname==='/'?{'content-security-policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"}:{})});return res.end(data);
  }
  let length=0;const chunks=[];
  for await(const chunk of req){length+=chunk.length;if(length>65536){res.writeHead(413);return res.end('Request too large');}chunks.push(chunk);}
  const request=new Request(url,{method,headers:Object.fromEntries(Object.entries(req.headers).filter(([,v])=>typeof v==='string')),body:['GET','HEAD'].includes(method)?undefined:Buffer.concat(chunks)});
  const answer=await api(request,req.socket.remoteAddress||'local');res.writeHead(answer.status,Object.fromEntries(answer.headers));
  if(!answer.body)return res.end();const stream=Readable.fromWeb(answer.body);res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res);
 }catch(e){console.error('HTTP:',e.message);if(!res.headersSent)res.writeHead(500,{'content-type':'application/json'});res.end('{"success":false,"message":"Request failed."}');}
});
}
import {pathToFileURL} from 'node:url';
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)createServer().listen(port,host,()=>{console.log('SupportFlow AI listening on http://'+host+':'+port);if(!remoteQueue())schedule();});

