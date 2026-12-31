/* Explicit, opt-in real-service acceptance run. Uses only the built-in sketches. */
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 if(!process.argv.includes('--confirm-live'))throw new Error('Pass --confirm-live for real service requests.');
 const buttonOnly=process.argv.includes('--button-only');
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 const p=await browser.newPage({viewport:{width:1280,height:1000},colorScheme:'light'});
 p.setDefaultTimeout(75000);
 p.on('pageerror',e=>console.log('page error',e.message));
 await p.goto('http://127.0.0.1:8765/');
 if(!buttonOnly)await p.locator('#modelMark.connected').waitFor();
 await p.getByText('Wokwi CI 云仿真',{exact:false}).first().waitFor({timeout:4500});
 assert((await p.innerText('#enginePick')).includes('Wokwi'));
 const run=async()=>{
   const r=p.waitForResponse(r=>r.url().endsWith('/api/run'));
   await p.click('#run'); const res=await (await r).json();
   if(res.error)throw Error(res.error);
   assert.equal(res.engine,'Wokwi CI');
   console.log('Wokwi CI',res.size,res.times,'D2–D7',res.samples.map(row=>[2,3,4,5,6,7].map(i=>row[i])));
   await p.locator('#capture:visible').waitFor();
   return res.samples
 };
 if(!buttonOnly){
 const led=await run();
 assert.equal(led[0][2],1);assert.equal(led[1][3],1);assert.equal(led[2][6],1);
 assert.notEqual(led[2][4],1);assert.equal(led[3][5],1);
 await p.fill('#chat','第三盏灯不亮，我怀疑循环出了问题，该怎么验证？');
 const response=p.waitForResponse(r=>r.url().endsWith('/api/chat'));
 await p.click('#send');const reply=await (await response).json();
 if(reply.error)throw Error(reply.error);
 console.log('Live answer, chars',reply.reply.length);
 assert(reply.reply.trim().length>0);
 await p.locator('#chat:enabled').waitFor();
 console.log('Displayed answer source:',(await p.innerText('#feed')).includes(reply.reply)?'live':'guarded');
 }
 await p.locator('#project').click();await p.locator('#shade [data-act="switch"][data-val="1"]').click();
 const key=await run();
 assert.equal(key[0][2],1);assert.equal(key[1][2],0);
 assert.equal(key[0][5],1);assert.equal(key[1][5],0);
 console.log('Live acceptance passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
