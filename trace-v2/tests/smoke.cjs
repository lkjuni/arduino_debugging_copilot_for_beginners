const {chromium}=require('playwright');
const assert=require('node:assert/strict');
async function main(){
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 const p=await b.newPage({viewport:{width:1440,height:900},colorScheme:'light'});
 p.on('pageerror',e=>console.log('ERROR',e.stack.slice(0,400)));
 p.on('console',m=>{if(m.type()==='error')console.log(m.type(),m.text().slice(0,200))});
 p.on('response',r=>{if(r.status()>=400)console.log(r.status(),r.url())});
 p.setDefaultTimeout(5000);
 await p.goto('http://127.0.0.1:8766/');
 await p.waitForTimeout(600);
 await p.screenshot({path:'tmp/trace-v2.png'});
 console.log(await p.evaluate(()=>[document.body.scrollWidth,document.querySelectorAll('[data-pin]').length,document.querySelector('#model').textContent]));
 await p.click('#run');
 await p.waitForTimeout(3400);
 console.log((await p.textContent('#buildLog')).slice(0,400),(await p.textContent('#serialLog')).slice(0,160),await p.textContent('#time'),await p.evaluate(()=>Array.from(document.querySelectorAll('#parts wokwi-led'),l=>l.value)));
 await p.screenshot({path:'tmp/trace-live2.png'});
 assert.ok((await p.textContent('#serialLog')).length>0);
 }finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
