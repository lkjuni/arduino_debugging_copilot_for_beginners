// Display actual samples from the worker or the Wokwi VCD. Missing values leave gaps.
export function makeScope(){
 const canvas=document.getElementById('plot'),box=document.getElementById('scope'),rate=document.getElementById('sampleRate');
 const rows=document.getElementById('channels'),ctx=canvas.getContext('2d');
 const colors=['#dc4836','#ce790c','#099363','#3774d1'];
 const names=Array.from({length:20},(_,n)=>n<14?'D'+n:'A'+(n-14));
 const data=[],selects=[],labels=[];
 let cursor=null,requested=false,custom=false,isCloud=false;
 function draw(){
  requested=false;
  const w=canvas.clientWidth,h=canvas.clientHeight,dpi=devicePixelRatio;
  if(!w||!h||box.hidden)return;
  if(canvas.width!==Math.round(w*dpi)||canvas.height!==Math.round(h*dpi)){
   canvas.width=Math.round(w*dpi);canvas.height=Math.round(h*dpi)
  }
  ctx.setTransform(dpi,0,0,dpi,0,0);ctx.clearRect(0,0,w,h);
  const end=Math.max(data.at(-1)?.ms||0,4000),start=end-4000;
  const at=t=>Math.min(w-1,Math.max(0,(t-start)*w/4000)),band=h/4;
  let sample=data.at(-1);
  if(cursor!=null&&data.length){
   const t=start+4000*cursor/w;
   sample=data.reduce((a,b)=>Math.abs(a.ms-t)<Math.abs(b.ms-t)?a:b)
  }
  rate.textContent=sample?(isCloud?'云端 · 25 ms':'本机 · 16 ms')+' 采样　'+(sample.ms/1000).toFixed(3)+' s':'运行仿真后可在 Uno 上点选引脚';
  ctx.beginPath();ctx.strokeStyle='#e6eaf0';ctx.lineWidth=1;
  for(let t=Math.ceil(start/500)*500;t<end;t+=500){const x=Math.floor(at(t))+.5;ctx.moveTo(x,0);ctx.lineTo(x,h)}
  for(let i=1;i<4;i++){ctx.moveTo(0,i*band);ctx.lineTo(w,i*band)}ctx.stroke();
  for(let i=0;i<4;i++){
   const n=+selects[i].value,v=sample?.volts[n];
   labels[i].textContent=v==null?(sample?'—':''):+v.toFixed(2)+' V';
   ctx.lineWidth=1.8;ctx.strokeStyle=colors[i];ctx.beginPath();
   let prev=null;
   for(const row of data){
    const value=row.volts[n];if(value==null){prev=null;continue}
    const x=at(row.ms),y=(i+.8-.6*value/5)*band;
    if(prev==null)ctx.moveTo(x,y);else{ctx.lineTo(x,prev);ctx.lineTo(x,y)}
    prev=y
   }
   ctx.stroke();
   if(v!=null){ctx.fillStyle=colors[i];ctx.beginPath();ctx.arc(at(sample.ms),(i+.8-.6*v/5)*band,2.6,0,Math.PI*2);ctx.fill()}
  }
  if(cursor!=null&&sample){
   const x=at(sample.ms);ctx.strokeStyle='#788398';ctx.lineWidth=1;
   ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke()
  }
  if(!data.length){
   ctx.font='12px "Microsoft YaHei", sans-serif';ctx.fillStyle='#748296';ctx.textAlign='center';
   ctx.fillText('等待采样 · 最近 4 秒',w/2,h/2-6)
  }
 }
 function redraw(){if(!box.hidden&&!requested){requested=true;requestAnimationFrame(draw)}}
 function pick(n){
  if(!selects.some(el=>+el.value===n)){
   for(let j=3;j>0;j--)selects[j].value=selects[j-1].value;
   selects[0].value=n
  }
  custom=true;redraw()
 }
 for(let i=0;i<4;i++){
  const row=document.createElement('label');row.style.color=colors[i];
  const sel=document.createElement('select'),val=document.createElement('span');sel.ariaLabel='通道 '+(i+1);
  names.forEach((name,n)=>sel.add(new Option(name,n)));sel.onchange=()=>{custom=true;redraw()};
  selects.push(sel);labels.push(val);row.append(sel,val);rows.append(row)
 }
 canvas.onpointermove=e=>{cursor=e.offsetX;redraw()};
 canvas.onpointerleave=()=>{cursor=null;redraw()};
 new ResizeObserver(redraw).observe(canvas);
 const clear=()=>{data.length=0;cursor=null;redraw()};
 function reset(net,cloud,newProject=false){
  if(newProject)custom=false;
  clear();isCloud=cloud;
  if(custom)return;
  const uno=net.parts.find(p=>p.type==='wokwi-arduino-uno')?.id;
  const used=net.connections.flatMap(c=>c.slice(0,2)).filter(s=>s.startsWith(uno+':')).map(s=>s.split(':')[1]).map(n=>names.indexOf(/^\d+$/.test(n)?'D'+n:n)).filter(n=>n>=0);
  const pins=[...new Set([...used,13,2,3,4,5])];
  selects.forEach((sel,i)=>sel.value=pins[i])
 }
 return {reset,clear,pick,redraw,push({ms,volts}){
  data.push({ms,volts});while(data[0].ms<ms-4000)data.shift();redraw()
 }}
}
