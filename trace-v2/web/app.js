import {kinds,part,starter,visual,palette,checkNet,tag,key} from './project.js';
import {setupCanvas} from './canvas.js';
import {circuit} from './nets.js';
import {ic} from './icons.js';
import {makeScope} from './scope.js';

const $=id=>document.getElementById(id);
const esc=val=>String(val).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
document.querySelectorAll('[data-i]').forEach(n=>{n.outerHTML=ic(n.dataset.i)});
document.querySelectorAll('button[title]').forEach(el=>el.setAttribute('aria-label',el.title));
const storage='xunji.studio.2';
let all,current,tab='sketch',codeDoc,jsonDoc,swapping=false,draftDirty=false,codeTimer,toastTimer,previous,errLine;
let running=false,compiling=false,worker,cloudTimer,runId=0,cloud=false,info={},lastSample=0,lastTx=0,operation=null,asking=false;
let outputTab='serial',recent=null;
const use={code:true,net:true,serial:true,log:true};
const pop=$('pop'),dialog=$('modal');
const colors=palette;
const now=()=>new Date().toLocaleTimeString('zh-CN',{hour12:false});
function toast(txt,t=2700){
 clearTimeout(toastTimer);$('toast').textContent=txt;$('toast').hidden=false;
 toastTimer=setTimeout(()=>$('toast').hidden=true,t)
}
function save(){
 try{
  localStorage.setItem(storage,JSON.stringify({all,active:current.id}));
  $('saved').innerHTML=ic('check')+'已存到本机'
 }catch{$('saved').textContent='未保存';toast('本地存储空间不足，请导出工程。')}
}
function log(what,detail='',extra={}){
 current.logs.push({time:new Date().toISOString(),what,detail,...extra});
 if(current.logs.length>200)current.logs.shift()
}
function changed(detail,stale=true){
 if(stale&&recent)recent.stale=true;
 log('电路',detail);save();
 if(!draftDirty&&jsonDoc)replaceDoc(jsonDoc,format(current.net));
 if(!running&&!compiling)status('就绪');
}
function format(net){
 const rows=v=>v.map(item=>'    '+JSON.stringify(item)).join(',\n');
 return `{
  "version": 1,
  "editor": "wokwi",
  "author": "循迹",
  "parts": [
${rows(net.parts)}
  ],
  "connections": [
${rows(net.connections)}
  ]
}`
}
function replaceDoc(doc,value){
 if(doc.getValue()===value)return;
 swapping=true;doc.setValue(value);doc.clearHistory();swapping=false
}
function editable(){
 if(compiling||running){toast('先停止仿真，再更改接线。');return false}
 if(draftDirty){toast('请先应用或撤销 diagram.json 的修改。');return false}
 return true
}
const scope=makeScope();
const canvas=setupCanvas({ic,toast,editable,changed,project:()=>current,hidePop,probe(n){
 scope.pick(n);output('scope');log('观察引脚',n<14?'D'+n:'A'+(n-14));save()
},input(m){
 worker?.postMessage(m);
 if(m.op==='button'){log('按钮',m.id+(m.down?' 按下':' 松开'));save()}
}});
const editor=CodeMirror.fromTextArea($('source'),{
 lineNumbers:true,mode:'text/x-c++src',indentUnit:2,tabSize:2,smartIndent:true,autoCloseBrackets:true,
 styleActiveLine:true,matchBrackets:true,lineWrapping:false,extraKeys:{
  'Ctrl-/':'toggleComment','Cmd-/':'toggleComment','Ctrl-Enter':()=>toggleRun(),'Cmd-Enter':()=>toggleRun(),
  Tab:cm=>cm.somethingSelected()?cm.indentSelection('add'):cm.replaceSelection('  '),
  'Ctrl-S':()=>{if(tab==='diagram')applyDiagram();else{flush();save()}}
 }
});
CodeMirror.defineMIME('text/x-arduino-studio',{...CodeMirror.resolveMode('text/x-c++src'),builtins:Object.fromEntries('Serial setup loop pinMode digitalRead digitalWrite analogRead analogWrite millis micros delay delayMicroseconds constrain map tone noTone print println begin read available'.split(' ').map(s=>[s,true]))});
editor.on('cursorActivity',()=>{
 const pt=editor.getCursor();$('linecol').textContent='行 '+(pt.line+1)+'，列 '+(pt.ch+1)
});
editor.on('change',()=>{
 if(swapping||!current)return;
 if(tab==='diagram'){
  draftDirty=jsonDoc.getValue()!==format(current.net);$('apply').disabled=!draftDirty;
  current.draft=draftDirty?jsonDoc.getValue():null;save()
 }else{
  if(errLine!=null){editor.removeLineClass(errLine,'background','line-error');errLine=null}
  current.code=editor.getValue();
  if(recent)recent.stale=true;
  $('saved').textContent='正在保存…';
  clearTimeout(codeTimer);codeTimer=setTimeout(flush,550);
  if(running)status('运行中 · 代码已改动','warn')
 }
});
function flush(){
 clearTimeout(codeTimer);
 if(current&&previous!==current.code){
  const a=previous.split('\n'),b=current.code.split('\n');let i=0,j=0;
  while(i<a.length&&i<b.length&&a[i]===b[i])i++;
  while(j<a.length-i&&j<b.length-i&&a.at(-1-j)===b.at(-1-j))j++;
  const before=a.slice(i,a.length-j).join('\n').slice(0,350),after=b.slice(i,b.length-j).join('\n').slice(0,350);
  log('程序修改','从第 '+(i+1)+' 行起',{before,after});previous=current.code;save()
 }
}
function setTab(id){
 tab=id;
 swapping=true;
 const doc=tab==='sketch'?codeDoc:jsonDoc;
 if(editor.getDoc()!==doc)editor.swapDoc(doc);
 swapping=false;
 document.querySelectorAll('.filetabs .tab').forEach(b=>b.classList.toggle('active',b.dataset.a===tab));
 $('filemode').textContent=tab==='sketch'?'Arduino C++':'接线数据 · JSON';
 $('apply').hidden=tab==='sketch';$('apply').disabled=!draftDirty;
 editor.setOption('readOnly',tab==='diagram'&&(running||compiling));
 editor.refresh()
}
function applyDiagram(){
 if(!draftDirty)return true;
 if(running||compiling){toast('请先停止仿真。');return false}
 try{
  const net=checkNet(JSON.parse(jsonDoc.getValue()));draftDirty=false;current.draft=null;canvas.replace(net);
  replaceDoc(jsonDoc,format(current.net));$('apply').disabled=true;toast('接线已更新');return true
 }catch(e){toast('diagram.json · '+e.message,5300);return false}
}
function useProject(p){
 if(current){
  flush();stop();
  current.question=$('question').value;
 }
 current=p;previous=p.code;recent=null;draftDirty=!!p.draft;errLine=null;
 codeDoc=new CodeMirror.Doc(p.code,'text/x-arduino-studio');
 jsonDoc=new CodeMirror.Doc(p.draft||format(p.net),{name:'javascript',json:true});
 setTab(draftDirty?'diagram':'sketch');
 for(const id of ['serialLog','buildLog'])$(id).textContent='';
 $('question').value=p.question||'';
 $('name').textContent=p.name;document.title=p.name+' · 循迹';
 $('bench').classList.remove('widecode','wideboard');
 scope.reset(p.net,cloud,true);
 status('就绪');output('serial');canvas.load();chat();save();requestAnimationFrame(()=>{editor.refresh();canvas.fit()})
}
function init(){
 try{
  const obj=JSON.parse(localStorage.getItem(storage));
  if(!Array.isArray(obj.all)||!obj.all.length)throw Error('');
  all=obj.all;
  for(const p of all)p.net=checkNet(p.net);
  useProject(all.find(p=>p.id===obj.active)||all[0])
 }catch{
  all=[starter()];useProject(all[0])
 }
}
function create(k){
 const p=starter(k);
 if(all.some(x=>x.name===p.name))p.name+=' '+(all.length+1);
 all.unshift(p);useProject(p);log('创建工程',p.name);save()
}
function status(txt,style=''){
 $('simstatus').textContent=txt;$('simstatus').className='status '+style
}
function output(name){
 outputTab=name;
 $('serialLog').hidden=name!=='serial';$('sendrow').hidden=name!=='serial';$('baud').hidden=name!=='serial';
 $('buildLog').hidden=name!=='build';
 $('scope').hidden=$('sampleRate').hidden=name!=='scope';scope.redraw();
 document.querySelectorAll('#console .tab').forEach(el=>el.classList.toggle('active',el.dataset.a===name));
 $('bench').classList.remove('folded');editor.refresh()
}
function append(el,s){
 if(!s)return;
 const bottom=el.scrollTop+el.clientHeight>=el.scrollHeight-20;
 el.textContent=(el.textContent+s).slice(-35000);
 if(bottom)el.scrollTop=el.scrollHeight
}
function scrollError(msg){
 const match=msg.match(/sketch\.ino:(\d+):/);
 if(!match)return;
 setTab('sketch');errLine=Math.max(0,+match[1]-1);editor.addLineClass(errLine,'background','line-error');editor.scrollIntoView({line:errLine,ch:0},80)
}
async function post(path,body,signal){
 let r;
 try{r=await fetch('/api/'+path,{method:'POST',signal,headers:{'Content-Type':'application/json','X-Trace-Lab':'1'},body:JSON.stringify(body)})}
 catch(e){if(e.name==='AbortError')throw e;throw Error('无法访问本机服务，请重新启动第二版。')}
 const x=await r.json();if(!r.ok)throw Error(x.error||'请求失败');return x
}
async function refresh(){
 try{
  info=await post('studio',{});
  const name=info.model||info.shared;
  $('model').textContent=name?(info.model?'':'沿用 · ')+name:'未连接模型';
  $('model').className='muted'+(name?' on':'');
  $('model').title=name?(info.model?'当前模型 · ':'第一版已连接的模型 · ')+name:'在服务设置中连接';
  if(!info.wokwi)cloud=false;
  $('engineName').textContent=cloud?'Wokwi CI':'本机 AVR8js'
 }catch{$('model').textContent='离线'}
}
function runUI(){
 const busy=running||compiling;
 $('runBox').classList.toggle('stop',busy);
 $('run').innerHTML=ic(busy?'stop':'play')+(compiling?'取消':running?'停止仿真':'运行仿真');
 $('engine').disabled=busy;
 $('time').hidden=!running;
 $('sendtext').disabled=$('sendrow').querySelector('button').disabled=!running||cloud;
 $('sendtext').placeholder=cloud?'云端回放期间无法发送数据':'向串口发送数据…';
 document.querySelector('[data-a=parts]').disabled=busy;
 editor.setOption('readOnly',tab==='diagram'&&busy)
}
function stop(reason='已停止'){
 const had=running||compiling;runId++;operation?.abort();operation=null;
 worker?.terminate();worker=null;clearInterval(cloudTimer);running=false;compiling=false;
 if(had){
  canvas.locking('idle');status(reason);
  if(recent){
   if(recent.status!=='未能运行')recent.status=reason;
   recent.serial=$('serialLog').textContent.slice(-1500)
  }
  log('停止仿真',reason,{result:structuredClone(recent)});
  save()
 }
 runUI()
}
function showSample(data){
 if(!running)return;
 scope.push(data);
 if(data.text){append($('serialLog'),data.text);lastTx=performance.now()}
 canvas.paint({...data,tx:performance.now()-lastTx<100});
 if(data.ms-lastSample>=100||lastSample<0){
  lastSample=data.ms;$('time').textContent=(data.ms/1000).toFixed(2)+' s';
  const line=Object.entries(data.lights).filter(([,v])=>v>.02).map(([id])=>id).join('、')||'全部熄灭';
  if(recent&&recent.lights.at(-1)?.state!==line){
   recent.lights.push({ms:Math.round(data.ms),state:line});if(recent.lights.length>30)recent.lights.shift()
  }
  if(recent)recent.levels=data.volts.map(v=>Number.isFinite(v)?Math.round(v*100)/100:null);
  if(data.baud)$('baud').textContent='固件波特率 ≈ '+Math.round(data.baud);
  if(data.short)status('检测到电平冲突','warn');
  else if(!recent?.stale)status(cloud?'云端回放':'运行中','on')
 }
}
function replay(res,net){
 const c=circuit(net);
 append($('serialLog'),res.serial);
 let idx=0;
 cloudTimer=setInterval(()=>{
  const row=res.samples[idx];
  const d=c.evaluate(Array.from({length:20},(_,n)=>row[n]??2));
  showSample({...d,ms:res.times[idx]});
  if(++idx>=res.samples.length)stop('回放结束')
 },25)
}
async function toggleRun(){
 if(running||compiling){stop();return}
 if(!applyDiagram())return;
 if(!current.net.parts.some(p=>tag(p)==='arduino-uno')){toast('请添加 Arduino Uno，再运行程序。');return}
 if(cloud&&!info.wokwi){settings();return}
 canvas.command('cancel');flush();
 scope.reset(current.net,cloud);$('time').textContent='0.00 s';
 const id=++runId;
 compiling=true;canvas.locking('building');runUI();lastTx=0;lastSample=-200;
 status(cloud?'编译并采集云端波形…':'正在编译…');
 $('buildLog').className='';
 $('buildLog').textContent='['+now()+'] Arduino Uno · ATmega328P · 16 MHz\n正在编译 sketch.ino…\n';
 $('serialLog').textContent='';$('baud').textContent=cloud?'4 秒回放':'自动波特率';
 const snapshot={code:current.code,diagram:structuredClone(current.net),cloud};
 log('运行请求',cloud?'Wokwi CI':'AVR8js',{code:snapshot.code.slice(0,8000),connections:snapshot.diagram.connections});
 recent={engine:cloud?'Wokwi CI':'AVR8js',stale:false,lights:[],status:'编译中'};
 operation=new AbortController();
 try{
  const res=await post('build',snapshot,operation.signal);
  if(id!==runId)return;
  compiling=false;running=true;operation=null;
  const engine=cloud?'Wokwi CI':'AVR8js';
  recent.hash=res.hash;recent.status='已编译';
  log('编译成功',res.size+' 字节 · '+engine,{hash:res.hash});
  append($('buildLog'),'编译成功 · '+res.size+' / 32256 字节 · '+res.hash+'\n'+(cloud?'已收到 Wokwi 波形。':'加载固件到本机 AVR8js。')+'\n');
  $('bench').classList.remove('folded');output(outputTab==='scope'?'scope':'serial');canvas.locking(cloud?'replay':'local');
  runUI();save();status(recent.stale?'运行中 · 代码已改动':cloud?'云端回放':'运行中',recent.stale?'warn':'on');
  if(cloud)replay(res,snapshot.diagram);
  else{
   worker=new Worker('/cpu.js',{type:'module'});
   worker.onmessage=e=>{if(id===runId)showSample(e.data)};
   worker.onerror=e=>{if(id===runId){stop('仿真失败');append($('buildLog'),e.message||'AVR8js 未能启动');output('build')}};
   worker.postMessage({op:'start',flash:res.flash,project:snapshot.diagram})
  }
 }catch(e){
  if(id!==runId)return;
  recent.status='未能运行';recent.error=e.message;log('未能运行',e.message);
  stop('未能运行');status('未能运行','warn');$('buildLog').className='failed';append($('buildLog'),e.message);output('build');scrollError(e.message);save()
 }
}
function serialSend(){
 if(!worker||!running)return;
 const content=$('sendtext').value+({lf:'\n',crlf:'\r\n',none:''}[$('ending').value]);
 worker.postMessage({op:'send',text:content});log('串口发送',content.slice(0,150));$('sendtext').value='';save()
}
function hidePop(){pop.hidden=true;pop.style.visibility='';pop.innerHTML='';pop.dataset.role=''}
function menu(button,html,cls=''){
 pop.hidden=false;pop.className=cls;pop.innerHTML=html;
 pop.dataset.role=button.dataset.a;
 const r=button.getBoundingClientRect();
 pop.style.left=Math.max(8,Math.min(r.left,innerWidth-pop.offsetWidth-9))+'px';
 pop.style.top=(r.bottom+pop.offsetHeight+8>innerHeight?Math.max(6,r.top-pop.offsetHeight-5):r.bottom+6)+'px'
}
function item(a,text,icon,v='',chosen=false){
 return `<button class="${chosen?'chosen':''}" data-a="${a}" data-v="${esc(v)}">${ic(icon)}<span>${esc(text)}</span></button>`
}
const sep='<div class="sep"></div>';
function modal(title,html){
 hidePop();$('dialogtitle').textContent=title;$('dialogbody').innerHTML=html;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0
}
function library(el){
 if(!editable())return;
 menu(el,'<div class="row"><b>元件库</b><span class="fill"></span><button style="width:30px" class="icon" data-a="hide">'+ic('x')+'</button></div><div class="muted">点击添加，或拖到画布上</div><div class="grid"></div>','library');
 for(const [k,[name,w,h]] of Object.entries(kinds)){
  const b=document.createElement('button');b.className='piece';b.dataset.a='add';b.dataset.v=k;b.draggable=true;
  b.innerHTML='<div class="part-icon"></div><span>'+name+'</span>';
  const icon=visual(part(k,'demo',0,0,k==='resistor'?{value:'220'}:{}));
  icon.style.transform='scale('+Math.min(1.25,94/w,55/h)+')';
  b.firstElementChild.append(icon);
  b.ondragstart=e=>{e.dataTransfer.setData('application/x-trace-part',k);e.dataTransfer.effectAllowed='copy';setTimeout(()=>pop.style.visibility='hidden',0)};
  b.ondragend=()=>{pop.style.visibility='';hidePop()};
  pop.querySelector('.grid').append(b)
 }
}
function projects(el){
 menu(el,`<div class="cap">我的工程 · 本机</div>${all.map(p=>item('open',p.name,p===current?'check':'file',p.id,p===current)).join('')}${sep}
 ${item('new','新建空白工程','plus','blank')}${item('examples','从示例新建','layers')}${item('goal','名称与项目要求','book')}${sep}
 ${item('export','导出工程','save')}${item('import','导入工程','upload')}${item('delete','删除当前工程','trash')}`)
}
function goal(){
 modal('工程信息',`<label>工程名称<input id="projectName" value="${esc(current.name)}" maxlength="50"></label>
 <label>项目要求<textarea rows="5" maxlength="1200" id="projectGoal" placeholder="你希望这套电路实现什么功能？">${esc(current.goal)}</textarea></label>
 <p>项目要求会随工程保存，供你和助教参考。你可以随时修改设计。</p><div class="row"><span class="fill"></span><button class="primary" data-a="savegoal">保存</button></div>`)
}
function download(obj,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));
 a.download=current.name+'-'+name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function importProject(){
 const el=document.createElement('input');el.type='file';el.accept='.json';
 el.onchange=async()=>{
  try{
   if(!el.files[0])return;
   if(el.files[0].size>300000)throw Error('导入文件过大');
   const data=JSON.parse(await el.files[0].text()),p=starter('blank');
   p.name=String(data.name||'导入的电路').slice(0,50);
   p.net=checkNet(data.diagram||data);p.goal=String(data.goal||'').slice(0,1200);
   if(typeof data.code==='string')p.code=data.code;
   all.unshift(p);useProject(p);toast('工程已导入')
  }catch(e){toast('无法导入 · '+e.message,5000)}
 };
 el.click()
}
function showLog(){
 flush();
 modal('操作记录',`<p>只记录本工程的操作和测试结果，不要求按固定顺序完成。浏览器保留最近 200 条记录。</p>
 <button data-a="exportlog">${ic('save')}导出调试记录</button>
 ${current.logs.length?[...current.logs].reverse().map(rec=>`<div class="log"><span class="muted">${esc(new Date(rec.time).toLocaleString('zh-CN'))}</span>　<b>${esc(rec.what)}</b><p>${esc(rec.detail)}</p>${rec.before!=null?'<p>− '+esc(rec.before)+'\n+ '+esc(rec.after)+'</p>':''}</div>`).join(''):'<p>还没有操作记录。</p>'}`)
}
function help(){
 modal('使用工作台',`<h3>搭建电路</h3><p>从元件库拖入元件。拖动元件本体可移动，选中后按 R 旋转，Delete 删除。LED 与电阻的脚靠近面包板孔时会自动插入，每列上下各五孔分别相连。</p>
 <h3>布线</h3><p>鼠标靠近引脚可看名称。点起点，再点终点。中途点击空白处转弯，Esc 取消。选中导线可改色、改接或删除。Ctrl + Z 撤销。拖动画布平移，滚轮缩放，F 适应画布。</p>
 <h3>调试</h3><p>Ctrl + Enter 编译并运行。仿真中按住按钮或左右拖动电位器。串口支持输入与输出。编辑代码后需停止并重新运行。可直接修改 diagram.json 并应用。</p>
 <h3>引脚波形</h3><p>仿真时点 Uno 引脚，或在波形左侧选通道。横向每格 0.5 秒，停机后保留最近 4 秒，鼠标沿波形移动可读数。空白表示悬空或没有数据。本机每 16 毫秒采样，云端每 25 毫秒采样，可能漏掉高速变化和 PWM 边沿。</p>
 <h3>真实执行与简化模型</h3><p>支持 Arduino 单文件程序和核心库。AVR8js 实际执行 Uno 固件，画布使用简化的数字电平、阻性连接和 PWM 亮度模型，不计算真实电流或元件损坏。电位器需连接电源、地和 SIG。Wokwi 云端为四秒采样回放，最多八个数字引脚。</p>
 <h3>助教</h3><p>助教只在你点击发送后调用。可从输入框上方选择共享资料。关闭助教后，编程、接线与仿真仍可独立使用。</p>`)
}
function settings(){
 modal('服务与设置',`<h3>调试助教</h3><p>${info.model?'已连接 '+esc(info.model):info.shared?'沿用第一版已连接的 '+esc(info.shared)+'。通过本机接口发送你勾选的资料，不复制密钥。':'尚未连接模型。'} 你可以在第二版单独设置 OpenAI 兼容服务。</p>
 <h3>仿真引擎</h3><p>本机 AVR8js 可实时运行。${info.wokwi?'已验证 Wokwi CI。':'要使用云端采样，请先连接 Wokwi CI。'} 仅在运行菜单中选择云端时发送电路与固件。</p>
 <div class="row"><a class="link" href="/setup">${ic('gear')}连接服务</a><button data-a="help">工作台使用说明</button><button data-a="history">操作记录</button></div>`)
}
function chat(){
 $('welcome').hidden=!!current.messages.length;
 $('chatlist').innerHTML=current.messages.map(m=>`<div class="msg ${m.me?'mine':''}">${m.me?'':'<div class="by">'+ic('bot')+esc(m.by||'调试助教')+'</div>'}${esc(m.text)}</div>`).join('');
 $('thread').scrollTop=$('thread').scrollHeight;
 $('ask').disabled=asking||!$('question').value.trim();
 $('question').disabled=asking
}
async function ask(){
 const q=$('question').value.trim();if(!q||asking||$('work').classList.contains('closed'))return;
 if(!info.model&&!info.shared){settings();return}
 flush();
 const owner=current;
 const ctx={当前问题:q,项目:current.name,项目要求:current.goal||'自由搭建',实验环境:'开放式 Arduino Uno 工作台。学生自由接线编程，自主决定调试顺序。仅在本次主动求助时回答，不要强制分步。',历史对话:current.messages.slice(-10).map(m=>[m.me?'学生':'助教',m.text.slice(-550)])};
 if(use.code)ctx.当前程序=current.code.slice(0,6500);
 if(use.net){
  ctx.当前元件=current.net.parts.map(p=>[p.id,tag(p),p.attrs]);ctx.电气连通组=circuit(current.net).groups;
  ctx.接线状态=draftDirty?'未应用的 JSON 不计入画布':'当前画布接线'
 }
 if(use.serial){
  ctx.实际运行=recent?{引擎:recent.engine,状态:recent.status,之后有改动:recent.stale,灯光变化:recent.lights.slice(-10),引脚电压D0到D13及A0到A5:recent.levels}:null;
  if(use.code)ctx.编译信息=$('buildLog').textContent.slice(-1100);
  ctx.串口输出=$('serialLog').textContent.slice(-900)
 }
 if(use.log)ctx.近期操作=current.logs.slice(-12).filter(r=>!['学生提问','模型回复','串口发送'].includes(r.what)&&(use.net||r.what!=='电路')&&(use.code||!['程序修改','未能运行'].includes(r.what))).map(r=>[r.what,r.detail.slice(0,140)]);
 const waiting={text:'正在查看你分享的工程信息…'};
 current.messages.push({me:true,text:q},waiting);$('question').value='';current.question='';asking=true;log('学生提问',q);chat();
 try{
  const res=await post('ask',{shared:!!info.shared,context:ctx});
  waiting.text=res.reply;waiting.by=res.model;
  if(current===owner)log('模型回复',res.reply)
 }catch(e){waiting.by='请求失败';waiting.text=e.message}
 finally{asking=false;chat();save()}
}
function contextMenu(el){
 menu(el,'<div class="cap">提问时附带的资料</div>'+Object.entries({code:'当前代码',net:'元件与接线',serial:'运行信息与串口',log:'近期操作'}).map(([k,t])=>`<label><input type="checkbox" data-ctx="${k}" ${use[k]?'checked':''}>${t}</label>`).join('')+'<div class="cap">始终包括当前问题、要求与近期对话。</div>')
}
function action(a,v,el){
 if(canvas.command(a,v))return;
 switch(a){
 case 'run':toggleRun();break;
 case 'engine':menu(el,item('selectengine','本机实时仿真','chip','local',!cloud)+item('selectengine','Wokwi CI · 4 秒回放','cloud','cloud',cloud)+'<div class="cap">云端会发送电路和固件，消耗仿真额度。按钮和电位器实时交互请选本机。</div>');break;
 case 'selectengine':if(v==='cloud'&&!info.wokwi){settings();break}cloud=v==='cloud';$('engineName').textContent=cloud?'Wokwi CI':'本机 AVR8js';runUI();break;
 case 'parts':library(el);break;
 case 'color':menu(el,'<div class="cap">导线颜色</div><div class="colors">'+colors.map((c,i)=>`<button data-a="pickcolor" data-v="${i}" class="${canvas.color()===c?'chosen':''}" title="${c}"><span class="swatch" style="background:${c}"></span></button>`).join('')+'</div>');break;
 case 'sketch':case 'diagram':setTab(a);break;
 case 'apply':applyDiagram();break;
 case 'fullboard':case 'fullcode':{
  const style=a==='fullboard'?'wideboard':'widecode';
  $('bench').classList.toggle(style);
  requestAnimationFrame(()=>{editor.refresh();canvas.fit()});break
 }
 case 'serial':case 'build':case 'scope':output(a);break;
 case 'clear':if(outputTab==='scope')scope.clear();else $(outputTab+'Log').textContent='';break;
 case 'send':serialSend();break;
 case 'fold':$('bench').classList.toggle('folded');break;
 case 'projects':projects(el);break;
 case 'open':useProject(all.find(p=>p.id===v));break;
 case 'new':dialog.close();create(v);break;
 case 'examples':modal('从示例新建','<p>每个示例都是可以任意改动的普通工程。现有工程会保留。</p>'+[['chase','四灯流水灯'],['button','按钮指示灯'],['pot','电位器调光']].map(([k,t])=>'<div class="row">'+item('new',t,'plus',k)+'</div>').join(''));break;
 case 'goal':goal();break;
 case 'savegoal':current.name=$('projectName').value.trim()||'未命名工程';current.goal=$('projectGoal').value.trim();$('name').textContent=current.name;document.title=current.name+' · 循迹';log('更新要求',current.goal);save();dialog.close();break;
 case 'export':if(applyDiagram())download({name:current.name,code:current.code,goal:current.goal,diagram:current.net},'工程');break;
 case 'import':importProject();break;
 case 'delete':modal('删除当前工程','<p>将从本机删除「'+esc(current.name)+'」及它的调试记录。此操作无法撤销。</p><div class="row"><button data-a="close">取消</button><button class="primary" data-a="confirmdelete">确认删除</button></div>');break;
 case 'confirmdelete':dialog.close();all=all.filter(p=>p!==current);if(!all.length)all=[starter('blank')];useProject(all[0]);break;
 case 'history':showLog();break;
 case 'exportlog':download({name:current.name,log:current.logs,chat:current.messages,latest:recent,code:current.code,diagram:current.net},'调试记录');break;
 case 'assistant':$('work').classList.toggle('closed');$('assistantToggle').setAttribute('aria-pressed',!$('work').classList.contains('closed'));editor.refresh();break;
 case 'ask':ask();break;
 case 'newchat':if(asking)return;modal('清空助教对话','<p>清空后，后续提问不会附带这段对话。操作记录仍保留。</p><button class="primary" data-a="clearchat">清空</button>');break;
 case 'clearchat':current.messages=[];chat();save();dialog.close();break;
 case 'context':contextMenu(el);break;
 case 'settings':settings();break;
 case 'help':help();break;
 case 'close':dialog.close();break;
 }
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-a]');
 if(!el){if(!pop.contains(e.target))hidePop();return}
 const {a,v}=el.dataset;
 const same=!pop.hidden&&pop.dataset.role===a;hidePop();if(same)return;
 action(a,v,el)
});
pop.addEventListener('change',e=>{
 if(e.target.dataset.ctx){use[e.target.dataset.ctx]=e.target.checked;$('ctxText').textContent='工程资料 · '+Object.values(use).filter(Boolean).length}
});
$('question').oninput=()=>{$('ask').disabled=asking||!$('question').value.trim()};
$('question').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();ask()}};
$('sendtext').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)serialSend()};
dialog.onclick=e=>{if(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left)dialog.close()};
document.addEventListener('keydown',e=>{
 if(dialog.open)return;
 if(e.key==='Escape'){hidePop();canvas.command('cancel');return}
 if(e.target.closest('input,textarea,select,.CodeMirror'))return;
 const ctrl=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
 const a=ctrl?(k==='z'?(e.shiftKey?'redo':'undo'):k==='y'?'redo':k==='d'?'duplicate':k==='enter'?'run':null):({r:'rotate',delete:'remove',backspace:'remove',f:'fit'})[k];
 if(a){e.preventDefault();action(a)}
});
for(const id of ['split','rowSplit']){
 const el=$(id);
 el.onpointerdown=e=>{
  el.setPointerCapture(e.pointerId);const r=$('bench').getBoundingClientRect();
  el.onpointermove=ev=>{
   if(id==='split')$('bench').style.setProperty('--code',Math.min(r.width-310,Math.max(300,ev.clientX-r.left))+'px');
   else $('bench').style.setProperty('--bottom',Math.min(r.height-260,Math.max(125,r.bottom-ev.clientY))+'px')
  };
  el.onlostpointercapture=()=>el.onpointermove=null
 };
 el.ondblclick=()=>$('bench').style.removeProperty(id==='split'?'--code':'--bottom')
}
new ResizeObserver(()=>editor.refresh()).observe($('editorWrap'));
window.addEventListener('pagehide',()=>{flush();current.question=$('question').value;save()});
window.addEventListener('focus',refresh);
window.addEventListener('resize',hidePop);
function closeNarrow(){if(innerWidth<=1000){$('work').classList.add('closed');$('assistantToggle').setAttribute('aria-pressed','false')}}
matchMedia('(max-width: 1000px)').addEventListener('change',closeNarrow);closeNarrow();
init();runUI();refresh();
