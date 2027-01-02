const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
async function main(){
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const p=await b.newPage({viewport:{width:1480,height:920}});
 const errors=[];
 p.on('pageerror',e=>{console.log(e.stack.slice(0,350));errors.push(e)});
 p.setDefaultTimeout(4200);
 const click=s=>p.locator(s).first().click(),btn=a=>click('[data-a="'+a+'"]');
 const net=()=>p.evaluate(()=>{const v=JSON.parse(localStorage.getItem('xunji.studio.2'));return v.all.find(i=>i.id===v.active).net});
 const xy=async s=>{const pos=await p.locator(s).boundingBox();return [pos.x+pos.width/2,pos.y+pos.height/2]};
 const drag=async(a,z)=>{await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(...z,{steps:12});await p.mouse.up()};
 const part=k=>'#parts [data-part="'+k+'"]',pin=k=>'[data-pin="'+k+'"]';
 try{
 await p.goto('http://127.0.0.1:8766/');await p.waitForSelector('.part');
 const demos=await p.evaluate(async()=>{const {starter}=await import('/project.js');return ['chase','button','pot','blank'].map(k=>starter(k).net)});
 fs.writeFileSync('tmp/trace-v2-diagrams.json',JSON.stringify(demos));
 await btn('scope');await btn('run');await p.waitForFunction(()=>parseFloat(document.querySelector('#time').textContent)>3.5,undefined,{timeout:15000});
 await p.mouse.move(40,22);await p.screenshot({path:'tmp/trace-preview.png'});
 await btn('run');
 await btn('assistant');await btn('fullboard');
 await p.waitForTimeout(200);
 const led=await xy(part('led1'));
 await drag(led,[led[0]-151,led[1]+30]);
 assert.equal((await net()).connections.length,22);
 await p.keyboard.press('r');assert.equal((await net()).parts.find(x=>x.id==='led1').rotate,90);
 await p.keyboard.press('Control+z');await p.keyboard.press('Control+z');
 assert.equal((await net()).connections.length,24);
 await click(part('r1'));await p.fill('#ohms','1000');await p.press('#ohms','Enter');await p.locator('#ohms').blur().catch(()=>{});
 assert.equal((await net()).parts.find(x=>x.id==='r1').attrs.value,'1000');
 const ab=await xy(pin('bb1:4b.j'));
 await p.mouse.click(ab[0],ab[1]+22);
 await btn('rewire');await click(pin('uno:9'));
 assert.equal((await net()).connections.find(w=>w[0]==='bb1:4b.j')[1],'uno:9');
 await btn('parts');
 const stage=await p.locator('#stage').boundingBox();
 await p.locator('#pop [data-v=led]').dragTo(p.locator('#stage'),{targetPosition:{x:stage.width-96,y:143}});
 assert.equal((await net()).parts.length,11);
 await btn('parts');await p.waitForSelector('#pop .piece');await p.keyboard.press('Escape');
 await click(part('led5'));await p.keyboard.press('Delete');assert.equal((await net()).parts.length,10);
 await btn('projects');const download=p.waitForEvent('download');await btn('export');const path=await (await download).path();
 await btn('projects');const chooser=p.waitForEvent('filechooser');await btn('import');await (await chooser).setFiles(path);
 await p.waitForFunction(()=>JSON.parse(localStorage.getItem('xunji.studio.2')).all.length===2);
 assert.equal((await net()).connections.find(w=>w[0]==='bb1:4b.j')[1],'uno:9');
 await btn('history');await p.waitForSelector('#modal[open]');await btn('close');await btn('settings');
 await click('#dialogbody a');await p.waitForURL('**/setup');await click('header a');await p.waitForSelector('.part');
 assert.equal(errors.length,0);
 console.log('OK: drag detach/rotate/undo, resistor, wire retarget, drop, delete, export/import, settings');
 }catch(e){await p.screenshot({path:'tmp/trace-boarderror.png'});throw e}
 finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
