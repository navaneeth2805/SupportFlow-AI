import {createRequire} from 'node:module';
import {readFile,mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const base=process.env.TEST_ORIGIN||'http://127.0.0.1:4310';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--disable-gpu','--disable-background-networking','--no-first-run','--disable-crash-reporter']});
try{
 const ctx=await browser.newContext({viewport:{width:1366,height:900}}),page=await ctx.newPage();
 // Optional in-process transport exercises the complete renderer and actual backend when loopback is unavailable.
 if(process.env.BROWSER_IN_PROCESS==='1'){
   process.env.DATA_DIR=await mkdtemp(join(tmpdir(),'sf-browser-'));delete process.env.DATABASE_URL;delete process.env.REDIS_URL;delete process.env.APP_ORIGIN;
   const {api}=await import('../src/server/api.mjs');
   await page.route(base+'/**',async route=>{
     const b=route.request(),url=new URL(b.url()),path=url.pathname;
     if(path==='/api/stream')return route.fulfill({status:200,contentType:'text/event-stream',body:'retry: 120000\n\n'});
     if(path.startsWith('/api/')){
       const h=await b.allHeaders(),r=await api(new Request(b.url(),{headers:h,method:b.method(),body:b.postData()||undefined}));
       if(r.headers.has('set-cookie')){const token=r.headers.get('set-cookie').split(';')[0].split('=')[1];await ctx.addCookies([{name:'sf_session',value:token,url:base,httpOnly:true,sameSite:'Lax'}]);}
       return route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()});
     }
     const files={'/':['public/local.html','text/html'],'/local-app.js':['public/local-app.js','text/javascript'],'/style.css':['public/style.css','text/css']};
     if(files[path])return route.fulfill({contentType:files[path][1],body:await readFile(files[path][0])});return route.abort();
   });
 }
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base);await page.getByLabel('Your name').fill('Integration Tester');
 await page.getByLabel('Workspace name').fill('Browser QA');await page.getByLabel('Email address').fill('tester-'+Date.now()+'@example.test');await page.getByLabel('Password',{exact:true}).fill('Browser-test-pass-123!');
 await page.getByRole('button',{name:'Create workspace',exact:true}).click();await page.getByRole('heading',{name:'Command center.'}).waitFor();
 await page.getByRole('button',{name:'New ticket',exact:true}).first().click();await page.getByLabel('Customer name').fill('Alex');
 await page.getByLabel('Customer email').fill('alex@example.test');await page.getByLabel('Subject',{exact:true}).fill('Account access');
 await page.getByLabel('Message',{exact:true}).fill('My account was hacked. Please help.');await page.locator('dialog').getByRole('button',{name:'Create ticket',exact:true}).click();
 await page.getByRole('heading',{name:'Account access',exact:true}).waitFor();await page.getByRole('button',{name:'AI analysis',exact:true}).click();await page.getByText(/SECURITY_INCIDENT/).first().waitFor();
 const nav=page.locator('nav');const names=await nav.locator('button').evaluateAll(bs=>bs.map(b=>b.getAttribute('title')));
 for(const name of names){await nav.getByTitle(name,{exact:true}).click();await page.locator('.content h1').first().waitFor();}
 if(process.env.QA_SCREENSHOT){await nav.getByTitle('Command Center',{exact:true}).click();await page.screenshot({path:process.env.QA_SCREENSHOT});}
 await nav.getByTitle('Knowledge Base',{exact:true}).click();await page.getByRole('button',{name:'New article'}).click();
 await page.getByLabel('Title',{exact:true}).fill('CSV exports');await page.getByLabel('Article content').fill('Open Reports and select Export.');await page.getByLabel('Publication status').selectOption('APPROVED');
 await page.getByRole('button',{name:'Save changes'}).click();await page.getByRole('heading',{name:'CSV exports'}).waitFor();
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Open navigation'}).click();await nav.getByTitle('Command Center',{exact:true}).click();await page.getByRole('heading',{name:'Command center.'}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Horizontal overflow on mobile');assert.deepEqual(errors,[]);
 console.log('Passed registration, ticket creation, escalation detail, all '+names.length+' pages, knowledge approval and mobile navigation.');
} finally {await browser.close();}

