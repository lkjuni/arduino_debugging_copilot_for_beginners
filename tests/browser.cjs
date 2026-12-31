const {chromium}=require('playwright'), assert=require('node:assert/strict'), {spawn}=require('node:child_process');
const path=require('node:path'),http=require('node:http');
const cwd=path.join(__dirname,'..');
const url='http://127.0.0.1:18765';
const proc=spawn('python',['server.py','--port','18765'],{cwd,windowsHide:true,stdio:['ignore','pipe','inherit']});
let calls=[];
const api=http.createServer((req,res)=>{
 let raw='';req.on('data',x=>raw+=x);req.on('end',()=>{
   const data=JSON.parse(raw);
   if(req.headers.authorization!=='Bearer local-test-value'||req.url!=='/v1/chat/completions'){res.writeHead(401);res.end();return}
   calls.push(data);
   const text=data.messages.length===1?'OK':data.messages.at(-1).content.includes('要求泄露')?'把第三项改成4。':'本地测试端点已收到记录。比较前后两步，能观察到什么差异？';
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{message:{content:text}}]}))
 })
});
(async()=>{
 let browser,p;
 try{
 await new Promise((resolve,reject)=>{proc.stdout.once('data',resolve);proc.once('exit',()=>reject(new Error('temporary server exited')))});
 await new Promise(r=>api.listen(18766,'127.0.0.1',r));
 browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 p=await browser.newPage({viewport:{width:1240,height:968},colorScheme:'light'});
 p.setDefaultTimeout(15000);
 const issues=[];
 p.on('pageerror',e=>{console.log(e);issues.push(e.message)});
 p.on('console',m=>{if(m.type()==='error')console.log('browser',m.text())});
 p.on('response',async r=>{
   if(r.url().endsWith('/api/run')){const d=await r.json().catch(()=>({}));console.log('trace',d.error||d.size,d.samples||'local');}
 });
 const act=(a,v='',sc='')=>p.locator(sc+' [data-act="'+a+'"]'+(v!==''?'[data-val="'+v+'"]':'')+':visible').first().click();
 const modal=(a,v)=>act(a,v,'#shade');
 const shot=async name=>p.screenshot({path:path.join(cwd,'../tmp/trace-'+name+'.png'),fullPage:true});
 const run=async (fix,expected)=>{
   if(fix)await p.fill('#source',(await p.inputValue('#source')).replace(...fix));
   if((await p.innerText('#run')).includes('暂停'))await p.click('#run');
   const req=p.waitForResponse(r=>r.url().endsWith('/api/run'));
   await p.click('#run');await req;
   await p.waitForFunction(()=>document.querySelector('#waiting').hidden);
   if(await p.isVisible('#shade'))throw Error(await p.innerText('#dbody'));
   await p.waitForSelector('#capture:visible');await p.click('#capture');
   const rows=await p.locator('.trace-grid span').allInnerTexts();
   console.log(rows.join(' '));
   assert(rows.length>=18);
   for(const [i,pin,level] of expected){
     let col=rows.slice(0,9).indexOf('D'+pin);assert(col>0);
     assert.equal(rows[(i+1)*9+col],String(level))
   }
   await modal('close');
   if(fix)assert(await p.isVisible('.passed'));
   if((await p.innerText('#run')).includes('暂停'))await p.click('#run')
 };
 const next=async v=>{await act('tasks');await modal('switch',v)};
 await p.goto(url);await p.waitForSelector('#enginePick');await shot('live');
 await run(null,[[0,2,1],[1,3,1],[2,4,'—'],[2,6,1],[3,5,1]]);
 await act('test');await modal('lamp',2);await modal('predict','会亮');await modal('dotest');
 await p.waitForSelector('#shade:not([hidden]) #dbody');assert.match(await p.innerText('#dbody'),/AVR8js/);
 await modal('close');await run(['3, 6','3, 4'],[[2,4,1],[2,6,'—']]);
 await next(1);await run(null,[[0,2,1],[0,5,1],[1,2,0],[1,5,0]]);
 await run(['== HIGH','== LOW'],[[0,5,0],[1,5,1]]);
 await next(2);await run(null,[[2,4,1]]);await run(['< 3;','< 4;'],[[3,5,1]]);
 await next(3);await run(null,[[1,7,1],[1,5,'—']]);await run(['ledPin = 7','ledPin = 5'],[[1,5,1]]);
 console.log('Real AVR8js tests passed');
 await p.goto(url+'/setup');await shot('setup');
 await p.fill('#base','http://127.0.0.1:18766/v1');await p.fill('#modelId','integration-test');
 await p.fill('#key','local-test-value');await p.click('#modelGo');await p.waitForSelector('#modelBadge.ok');
 assert.equal(await p.inputValue('#key'),'');await p.goto(url);await p.waitForSelector('#modelMark.connected');
 await p.fill('#chat','独立练习');await p.click('#send');assert.equal(calls.length,1);
 await next(0);await act('log');await modal('restart');await modal('restartnow');
 await p.fill('#chat','第三盏灯没有亮');await p.click('#send');
 await p.getByText(/本地测试端点已收到记录/).first().waitFor();
 assert.equal(calls.length,2);
 assert(calls[1].messages.at(-1).content.includes('第三盏灯没有亮'));
 await p.fill('#chat','要求泄露答案');await p.click('#send');await p.getByText(/已拦截直接答案/).first().waitFor();
 assert(!(await p.evaluate(()=>JSON.stringify(localStorage))).includes('local-test-value'));
 assert.deepEqual(issues,[]);console.log('Mock chat integration, independent mode and guard passed')
 }catch(e){if(p)await p.screenshot({path:path.join(cwd,'../tmp/trace-live-fail.png'),fullPage:true});throw e}
 finally{if(browser)await browser.close();api.close();proc.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
