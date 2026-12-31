// Inserted only by the loopback service. No endpoint credentials are sent to this page.
const liveState={cfg:{cloud:false,wokwi:false,model:''},busy:false,modelBusy:false};
const liveStyles=document.createElement('style');
liveStyles.textContent=`
#trace-lab .live-line{background:var(--paper);border-bottom:var(--line)}
#trace-lab .live-in{max-width:1540px;margin:auto;padding:6px clamp(12px,2.65cqw,44px);gap:11px;display:flex;flex-wrap:wrap;align-items:center;color:var(--mid);font-size:12px}
#trace-lab .live-in button{font-size:12px;border:var(--line);padding:5px 9px;gap:5px}
#trace-lab .live-in .g{height:14px;width:14px}
#trace-lab .live-in a{font-size:12.5px;text-decoration:none;color:var(--accent-lab);font-weight:600;padding:4px}
#trace-lab .live-ind{display:inline-flex;align-items:center;gap:6px;max-width:280px}
#trace-lab .live-ind::before{content:'';background:var(--mute);height:7px;width:7px;border-radius:50%;flex:none}
#trace-lab .live-ind.connected::before{background:var(--good)}
#trace-lab #modelMark{max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block}
#trace-lab #modelMark::before{display:inline-block;margin-right:7px;vertical-align:2px}
#trace-lab #capture{margin-left:auto;color:var(--mid);border-color:transparent}
#trace-lab #waiting{padding:10px 15px;background:var(--tint);color:var(--accent-lab);font-size:13px;text-align:center;position:sticky;top:0;z-index:8}
#trace-lab #waiting:before{content:'';display:inline-block;border-radius:50%;width:11px;height:11px;vertical-align:-2px;margin-right:9px;border:2px solid;border-top-color:transparent;animation:trace-spin .65s linear infinite}
#trace-lab .trace-grid{display:grid;grid-template-columns:1.5fr repeat(8,1fr);text-align:center;font-size:12px;background:var(--soft);border-radius:9px;overflow:auto;padding:10px;gap:5px}
#trace-lab .trace-grid span{display:block;padding:4px 2px}
#trace-lab .trace-grid .hi{color:var(--accent-lab);background:var(--tint);border-radius:6px;font-weight:bold}
@keyframes trace-spin{to{transform:rotate(1turn)}}
@container lab (max-width:670px){
 #trace-lab .live-in{gap:5px;padding:5px 9px}
 #trace-lab #modelMark{max-width:116px}
 #trace-lab #capture{margin-left:0}
 #trace-lab .live-in a{margin-left:auto}
 #trace-lab #capture:not([hidden]){order:5;width:100%;justify-content:flex-start}
 #trace-lab .trace-grid{grid-template-columns:1.8fr repeat(8,1fr);font-size:11px;padding:5px;gap:1px}
}`;
root.appendChild(liveStyles);
root.querySelector('.top').insertAdjacentHTML('afterend',`<div class="live-line"><div class="live-in">
 <span class="live-ind" id="modelMark">正在读取连接状态</span>
 <button id="enginePick" type="button">本机 AVR8js</button>
 <button id="capture" hidden></button><a href="/setup" id="setupLink" style="margin-left:auto">服务设置 ↗</a>
 </div></div><div hidden id="waiting" role="status"></div>`);
async function post(route,params,timeout=72000){
 const ctl=new AbortController(),tid=setTimeout(()=>ctl.abort(),timeout);
 try{
  const res=await fetch('/api/'+route,{method:'POST',signal:ctl.signal,headers:{'Content-Type':'application/json','X-Trace-Lab':'1'},body:JSON.stringify(params)});
  const val=await res.json();
  if(!res.ok)throw Error(val.error||'本机请求失败。');
  return val
 }catch(e){
  if(e.name==='AbortError')throw Error('本机请求超时，请稍后重试。');
  if(e instanceof TypeError)throw Error('无法访问本机服务，请确认启动窗口仍在运行。');
  throw e
 }finally{clearTimeout(tid)}
}
function labels(cfg){
 liveState.cfg=cfg;
 $('modelMark').textContent=cfg.model?'助教 · '+cfg.model:'规则助教';
 $('modelMark').classList.toggle('connected',!!cfg.model);
 $('enginePick').innerHTML=ic('chip')+(cfg.cloud?'Wokwi CI 云仿真':'本机 AVR8js')+ic('down');
 if(liveState.busy)return;
 $('setupLink').textContent=cfg.model&&cfg.wokwi?'服务设置 ↗':'连接服务 ↗'
}
async function refreshServices(){
 try{labels(await post('status',{},4500))}
 catch(e){$('modelMark').textContent='本机服务未连接';$('modelMark').classList.remove('connected')}
}
function busy(text=''){
 liveState.busy=!!text;
 $('waiting').hidden=!text;$('waiting').textContent=text;
 for(const x of [$('desk'),$('run'),$('project'),$('enginePick')])x.inert=!!text;
 $('run').disabled=!!text;
 if(!text)runBtn();else $('run').textContent='仿真中…';
}
function workerSample(b,button){
 return new Promise((resolve,reject)=>{
  const w=new Worker('/avr-worker.js',{type:'module'});
  const timeout=setTimeout(()=>end(null,'本机仿真耗时过长，请缩短延时。'),42000);
  function end(data,err){clearTimeout(timeout);w.terminate();if(err)reject(Error(err));else resolve(data)}
  w.onmessage=e=>end(e.data,e.data.error);
  w.onerror=()=>end(null,'无法启动 AVR8js，请使用支持模块化 Worker 的新版浏览器。');
  w.postMessage({times:b.times,pins:b.pins,flash:b.flash,button})
 })
}
async function measure(r,mini=null,forceLocal=false){
 const button=!!task().button,program=mini===null?s.code:miniCode(mini);
 const cloud=!!liveState.cfg.cloud&&!forceLocal;
 const times=mini!==null?[30]:button?[120,420]:r.frames.map((_,i)=>Math.max(.6,(i+.5)*r.p.delay));
 const signalPins=mini===null?r.p.pins:[r.p.pins[mini]];
 const data=await post('run',{cloud,code:program,button,diagram:task().net,pins:signalPins,times,mini:mini!==null});
 if(!cloud){
  $('waiting').textContent='编译完成 · AVR8js 正在运行 '+data.size+' 字节的 Uno 固件…';
  Object.assign(data,await workerSample(data,button&&mini===null));
  delete data.flash
 }
 if(!Array.isArray(data.samples)||data.samples.length!==times.length)throw Error('未返回全部采样点。');
 return data
}
function applyTrace(result,cap){
 const {pins,input}=layout(),mismatch=[];
 result.capture=cap;
 result.frames.forEach((f,i)=>{
  const row=cap.samples[i];
  f.lights=pins.map(n=>row[n]===1);
  if(task().button){
   f.level=row[input]==null?'未知':row[input]?'HIGH':'LOW';
   const out=row[result.p.pins[0]];
   f.output=out==null?'未知':out?'HIGH':'LOW';
   if(f.lights[0]!==f.pressed||row[input]!==Number(!f.pressed))mismatch.push(f.label)
  }else if(!f.lights[i]||f.lights.filter(Boolean).length!==1)mismatch.push(f.label)
 });
 if(mismatch.length&&!result.errors.length){
  result.kind='logic';result.errors.push({kind:'logic',text:'固件采样不符合目标。异常时刻为 '+mismatch.join('、')+'。'})
 }
 result.ok=!result.errors.length;
 return result
}
function decorate(){
 if(!shown)return;
 const cap=shown.capture;
 $('capture').hidden=!cap;
 if(cap)$('capture').innerHTML=ic('pulse')+esc(cap.engine)+' · '+cap.size+' B · 查看采样';
 if(!dirty()&&!playing&&!cap){
   $('status').textContent='示例预览';
   if(tab==='code')$('fileState').textContent='待编译验证'
 }
 if(!dirty()&&cap&&!playing){
  $('status').textContent=shown.ok?'固件验证通过':s.paused?'已暂停':cap.engine+' 回放';
  if(tab==='code')$('fileState').innerHTML=ic('check')+' 已编译 · '+cap.size+' B'
 }
}
function report(){
 const cap=shown.capture;
 if(!cap)return;
 const cell=x=>'<span>'+esc(x)+'</span>';
 const table=cell('时刻')+cap.pins.map(p=>cell('D'+p)).join('')+cap.samples.map((row,i)=>
    cell(cap.times[i]+' ms')+cap.pins.map(p=>row[p]===1?'<span class="hi">1</span>':cell(row[p]===0?'0':'—')).join('')).join('');
 openDialog('固件运行记录',`<div class="flex"><span class="section-id">${esc(cap.engine)}</span> Arduino Uno · 16 MHz</div>
 <p style="margin-top:10px">固件 ${cap.size} 字节　校验摘要 ${esc(cap.digest)}</p>
 <div class="trace-grid">${table}</div>
 <p style="margin-top:12px">1 表示高电平，0 表示低电平，— 表示未驱动或未知。${task().button?'在 250 ms 时按下按钮。':'在每个程序节拍的中点采样。'}</p>
 <div class="note">${cap.engine==='Wokwi CI'?'使用 Wokwi CLI 运行固件，从逻辑分析仪返回的 VCD 波形提取数值。':'使用 Wokwi 开源的 AVR8js 执行编译后的机器指令，读取 ATmega328P 引脚状态。'}${dirty()?' 程序已经改动，此处为上一次结果。':''}</div>`,true)
}
async function runFirmware(test=false,forceLocal=false){
 if(liveState.busy)return;
 if(!test&&playing){seek(frame);return}
 if(!test&&s.paused&&!dirty()&&shown.capture&&shown.capture.engine===(liveState.cfg.cloud?'Wokwi CI':'AVR8js')){
  s.paused=false;playing=true;paintFrame(frame);tick();return
 }
 if(test&&probe.key==='compare'){runTest();return}
 if(test&&dirty()){startTest();return}
 const owner=s,code=s.code,key=selected;
 const cloud=liveState.cfg.cloud&&!forceLocal;
 if(test)closeDialog();
 clearTimeout(editTimer);flushCode();halt();
 try{
  const result=simulate(code);
  busy(cloud?'正在编译 Uno 固件并向 Wokwi CI 请求引脚波形…':'正在使用 AVR-G++ 编译 sketch.ino…');
  const mini=test&&probe.key==='mini'?probe.index:null;
  const cap=await measure(result,mini,forceLocal);
  if(s!==owner||selected!==key||code!==s.code)return;
  if(mini===null)applyTrace(result,cap);
  busy();
  if(test){
   if(mini===null){shown=result;s.measured={code:s.code,data:cap};paintFrame(0)}
   runTest(cap)
  }else{
   validate(result);keep();
  }
 }catch(e){
  busy();
  record('仿真未完成',e.message);
  const options=[quick('返回编辑','edit')];
  if(cloud)options.push(quick('改用本机运行',test?'liveTestLocal':'liveRunLocal'));
  openDialog('未完成固件仿真','<p>'+esc(e.message)+'</p><div class="note">没有把上次结果当作这次的运行数据。实验台只编译当前教学模板支持的程序。</div>'+choices(options));
 }finally{busy()}
}
function modelControls(){
 const disabled=liveState.modelBusy;
 $('chat').disabled=disabled;
 $('send').disabled=disabled||!$('chat').value.trim();
 $('hint').disabled=disabled;
 $('mode').disabled=disabled;
 root.querySelectorAll('#feed .buttons button').forEach(b=>b.disabled=disabled)
}
async function coach(message,entry){
 const cfg=liveState.cfg,owner=s,idx=selected;
 if(!cfg.model||s.ind||liveState.modelBusy||s.finished)return;
 const fallback=message.text;
 const level=s.level;
 const context={
  实验:task().name,目标:task().goal,程序:s.code,接线:task().net.connections,
  代码是否有未运行的修改:dirty(),运行依据:shown.capture?.engine||'模板预览，尚未进行完整固件测试',
  观察结果:brief(shown),实测波形:shown.capture?.samples||null,
  阶段:['观察','假设','测试','复盘'][s.phase],提示强度:'L'+level,当前教学行动:s.lesson,
  学习困难线索:s.need,学生已选策略:s.strategy?skills[s.strategy].name:'尚未选择',
  最近一次测试:s.lastProbe?{预测:s.lastProbe.pred,证据:s.evidence}:null,
  历史对话:s.messages.slice(-9,-1).map(m=>({角色:m.me?'学生':m.info?'实验事件':'助教',内容:m.text})),
  规则层建议:fallback,界面可用操作:s.actions.map(a=>a[0])
 };
 liveState.modelBusy=true;message.text='正在结合你的实验记录思考…';message.tag=cfg.model;
 modelControls();
 try{
  const answer=await post('chat',{independent:false,context});
  if(!owner.messages.includes(message))return;
  const text=answer.reply;
  const leaks=/```|void\s+(setup|loop)|\{\s*2\s*,\s*3\s*,\s*4\s*,\s*5\s*\}|(?:改为|改成|替换为|换成|正确答案是|应该是)\s*[\x60“"']*(?:D?\d+|HIGH|LOW|OUTPUT)|\bvalue\s*==\s*LOW/i.test(text);
  const tooSpecific=level<3&&owner.phase<3&&/\bD[0-9]+\b|第\s*\d+\s*行/i.test(text);
  if(leaks||tooSpecific){
    message.tag='规则提示 · 已拦截直接答案';message.text=fallback;entry.guard='已拦截提前泄露答案的回复';
  }else{
    message.tag=answer.model+(level?' · L'+level:'');message.text=text;
    entry.what='模型反馈';entry.detail=text;entry.model=answer.model;
  }
 }catch(e){
  message.tag='规则提示 · 模型请求失败';message.text=fallback+'\n\n'+e.message;entry.error=e.message
 }finally{
  liveState.modelBusy=false;
  if(s===owner&&idx===selected&&!s.ind)renderCoach();
  modelControls();keep()
 }
}
function serviceHelp(){
 openDialog('联机实验台',`<h3>连接服务</h3><p>在「连接服务」里分别验证模型与 Wokwi CI。密钥只存放在本机服务内存中。关闭进程即失效。</p>
 <h3>运行可信结果</h3><p>打开实验先显示模板预览。点击「运行仿真」才会编译当前代码，选择本机 AVR8js 或 Wokwi CI 运行固件。点击顶部「查看采样」可查看每个采样时刻的引脚电平。电路图是本实验台绘制的示意图。</p>
 <h3>局部测试</h3><p>单灯与按键追踪会运行固件。对照测试只比较代码结构与接线。限用当前模板，可改引脚、电平、模式、循环上下界和延时。实验目标与验收规则固定，不能判断真实元件损坏。</p>
 <h3>助教</h3><p>连接后，输入内容、请求提示或完成测试时会结合代码、接线、对话和证据请求真实模型。连接异常会明确标注。独立模式仅记录笔记。教师视角用于演示教学决策，未做账号隔离。</p>`)
}
service={run:()=>runFirmware(),test:()=>runFirmware(true),restoreTrace:applyTrace,decorate,coach,help:serviceHelp};
const baseHandle=handle;
handle=function(action,value){
 if(action==='liveRunLocal'||action==='liveTestLocal'){
  closeDialog();runFirmware(action==='liveTestLocal',true);return
 }
 if(action==='pickLiveEngine'){
  if(value==='cloud'&&!liveState.cfg.wokwi){location.href='/setup';return}
  post('engine',{cloud:value==='cloud'}).then(config=>{labels(config);closeDialog()}).catch(e=>openDialog('无法切换','<p>'+esc(e.message)+'</p>'));return
 }
 if(liveState.busy&&!['close','help','log','teacher'].includes(action))return;
 if(liveState.modelBusy&&['hint','send','say','dotest','run','switch','restartnow','resetnow','setmode','test'].includes(action))return;
 baseHandle(action,value);decorate();modelControls()
};
function startLive(){
 document.title='循迹 · Arduino 联机实验台';
 $('capture').onclick=report;
 $('enginePick').onclick=()=>{
  const cfg=liveState.cfg;
  openDialog('选择仿真引擎',option('本机 AVR8js','使用 Wokwi 开源模拟器在浏览器内执行 Uno 固件。','pickLiveEngine','local',!cfg.cloud)+option('Wokwi CI',cfg.wokwi?'把固件和电路发送到 Wokwi，以实际波形驱动回放。':'前往设置，使用 CI Token 连接后启用。','pickLiveEngine','cloud',cfg.cloud))
 };
 decorate();refreshServices();
 window.addEventListener('focus',refreshServices);
 window.addEventListener('pageshow',refreshServices)
}
