const {chromium}=require('playwright');
const assert=require('node:assert/strict');
async function main(){
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const p=await b.newPage({viewport:{width:1366,height:768},colorScheme:'light'});
 const errors=[],asked=[];
 p.on('response',r=>{if(r.status()>=400)console.log('HTTP',r.status(),r.url())});
 p.on('requestfailed',r=>console.log('FAIL',r.url(),r.failure()));
 p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,240))});
 p.on('pageerror',e=>{console.log('ERROR',e.stack.slice(0,300));errors.push(e)});
 p.on('request',req=>{if(req.url().endsWith('/api/ask'))asked.push(req.url())});
 p.setDefaultTimeout(4800);
 const click=s=>p.locator(s).first().click(), btn=a=>click('[data-a="'+a+'"]'),shot=n=>p.screenshot({path:'tmp/trace-'+n+'.png'});
 const val=()=>p.evaluate(()=>document.querySelector('#parts wokwi-led').value);
 const code=text=>p.evaluate(text=>document.querySelector('.CodeMirror').CodeMirror.setValue(text),text);
 const get=()=>p.evaluate(()=>{const v=JSON.parse(localStorage.getItem('xunji.studio.2'));return v.all.find(i=>i.id===v.active)});
 const link=async(from,to)=>{for(const what of [from,to]) await click('[data-pin="'+what+'"]')};
 const sample=async kind=>{await btn('projects');await btn('examples');await click('#dialogbody [data-v="'+kind+'"]')};
 const run=async()=>{
  await click('#run');await p.waitForSelector('#time:visible',{timeout:17000});
  await p.waitForFunction(()=>parseFloat(document.querySelector('#time').textContent)>=.14);
  await p.waitForTimeout(180)
 };
 const stop=()=>click('#run');
 try{
 await p.goto('http://127.0.0.1:8766/');
 await p.waitForSelector('.part');await shot('small');
 await run();await p.waitForFunction(()=>document.querySelector('#serialLog').textContent.includes('LED 4'));
 console.log('Serial',await p.textContent('#serialLog'));
 await click('[data-pin="uno:5"]');await p.waitForSelector('#scope:visible');
 await p.waitForFunction(()=>document.querySelector('#channels span').textContent.includes('V'));
 await p.waitForTimeout(1400);await p.mouse.move(37,28);await shot('scope');
 await stop();
 await btn('projects');await click('#pop [data-v=blank]');await btn('parts');await shot('library');
 await click('#pop [data-v=led]');await shot('add');
 await link('uno:13','led1:A');await link('uno:GND.1','led1:C');
 const txt='void setup() {\n  pinMode(13,OUTPUT);\n  digitalWrite(13,HIGH);\n  Serial.begin(9600);\n}\nvoid loop() {\n  if (Serial.available()) Serial.write(Serial.read());\n}\n';
 await code(txt);
 console.log('manual wires',(await get()).net.connections);
 await run();assert.equal(await val(),true);await shot('own');
 await p.fill('#sendtext','XYZ123');await p.press('#sendtext','Enter');
 await p.waitForFunction(()=>document.querySelector('#serialLog').textContent.includes('XYZ123'));console.log('echo OK');await stop();
 await btn('undo');await run();assert.equal(await val(),false);console.log('unplugged OFF');await stop();
 await btn('redo');await run();assert.equal(await val(),true);console.log('rewired ON');await stop();
 await btn('diagram');
 const net=(await get()).net;
 net.connections[0][1]='led1:C';net.connections[1][1]='led1:A';
 await code(JSON.stringify(net,null,2));await btn('apply');
 await run();assert.equal(await val(),false);console.log('reversed OFF');await stop();
 await btn('sketch');await code('void setup() {\n  pinMode(6, OUTPUT)\n}\nvoid loop(){}');
 await click('#run');await p.waitForSelector('#buildLog.failed',{timeout:12000});console.log('compiler error',(await p.textContent('#buildLog')).slice(-190));assert.equal(await p.locator('.line-error').count(),1);
 await sample('button');await run();await shot('btn');assert.equal(await val(),false);
 const pos=await p.locator('#parts [data-part="btn1"]').boundingBox();
 await p.mouse.move(pos.x+pos.width/2,pos.y+pos.height/2);await p.mouse.down();
 await p.waitForTimeout(530);assert.equal(await val(),true);await p.mouse.up();await p.waitForTimeout(450);assert.equal(await val(),false);
 console.log('button OK',await p.textContent('#serialLog'));await stop();
 await sample('pot');await run();await shot('pot');
 const center=await p.locator('#parts [data-part="pot1"]').boundingBox();
 const input=async delta=>{await p.mouse.move(center.x+center.width/2,center.y+center.height/2);await p.mouse.down();await p.mouse.move(center.x+center.width/2+delta,center.y+center.height/2,{steps:5});await p.mouse.up();await p.waitForTimeout(500)};
 await input(143);assert.equal(await val(),true);await input(-224);
 console.log('pot output',(await p.textContent('#serialLog')).slice(-90));assert.equal(await val(),false);await stop();
 await p.reload();await p.waitForSelector('[data-part=pot1]');
 assert.equal((await get()).net.parts.find(k=>k.id==='pot1').attrs.value,'0');
 await p.setViewportSize({width:390,height:844});await shot('mobile');
 assert.equal(errors.length,0);assert.equal(asked.length,0);
 console.log('OK');
 }catch(e){await shot('error');console.log('on error', (await p.textContent('#buildLog')).slice(-350),(await p.textContent('#serialLog')).slice(-60));throw e}
 finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
