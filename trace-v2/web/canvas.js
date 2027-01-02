import {part,wire,kinds,mapPin,newPart,tag,visual,pinCache,palette,round} from './project.js';
import {circuit} from './nets.js';
const $=s=>document.getElementById(s);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function setupCanvas(api){
 const stage=$('stage'),scene=$('scene'),pins=$('pins'),wires=$('wires'),bar=$('floatBar'),tip=$('pinTip'),guide=$('guide');
 let sel=null,active=null,drag=null,col=2,zoom=1,tx=0,ty=0,mode='idle',held=null,live=null,fitAuto=true,origin=null,pointer=null;
 const cache=new Map(),nodes=new Map(),view=new Map(),back=[],forward=[];
 const net=()=>api.project().net;
 const get=id=>net().parts.find(p=>p.id===id);
 const selected=()=>sel?.id?get(sel.id):null;
 const atWire=()=>sel?.w!=null?net().connections[sel.w]:null;
 let manualColor=false,links;
 const io=k=>{
  if(!k)return -1;
  const [id,n]=k.split(':');
  if(tagSafe(get(id))!=='arduino-uno')return -1;
  return /^A[0-5]/.test(n)?14+(+n[1]):/^\d+$/.test(n)&&+n<14?+n:-1
 };
 const body=id=>view.get(id)?.firstElementChild;
 const label=(k)=>{
  const [id,name]=k.split(':'),p=get(id);
  if(!p)return k;
  const map={A:'正极 +',C:'负极 −',SIG:'信号',VCC:'电源',GND:'接地'};
  let info=tag(p)==='arduino-uno'&&/^\d+$/.test(name)?'D'+name:map[name]||name;
  if(live&&tag(p)==='arduino-uno'){
   const n=io(k),v=live.volts[n];
   if(n>=0)info+=v==null?' · 无读数':' · '+Number(v).toFixed(2)+' V'
  }
  return id+' · '+info
 };
 function partBox(p){
  const [,w,h]=kinds[tag(p)],turn=p.rotate%180!==0;
  return [p.left+w/2,p.top+h/2,turn?h:w,turn?w:h]
 }
 function transform(){
  scene.style.transform=`translate(${tx}px,${ty}px) scale(${zoom})`;
  $('ratio').textContent=Math.round(zoom*100)+'%';
  stage.style.backgroundPosition=`${tx%16}px ${ty%16}px`
 }
 function fit(){
  if(!stage.clientWidth||!stage.clientHeight)return;
  fitAuto=true;let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  const add=(x,y)=>{x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)};
  for(const p of net().parts){
   const [x,y,w,h]=partBox(p);add(x-w/2,y-h/2);add(x+w/2,y+h/2)
  }
  for(const w of net().connections)for(const p of route(w))add(p.x,p.y);
  if(!net().parts.length){add(-150,-105);add(150,105)}
  zoom=Math.min(1.85,Math.max(.12,Math.min((stage.clientWidth-62)/(x1-x0+10),(stage.clientHeight-81)/(y1-y0+10))));
  tx=stage.clientWidth/2-(x0+x1)*zoom/2;ty=(stage.clientHeight-23)/2-(y0+y1)*zoom/2;
  transform()
 }
 function scale(z,x=stage.clientWidth/2,y=stage.clientHeight/2){
  fitAuto=false;z=Math.max(.12,Math.min(5,z));tx=x-(x-tx)*z/zoom;ty=y-(y-ty)*z/zoom;zoom=z;transform()
 }
 function history(){
  $('undo').disabled=!back.length||mode!=='idle';
  $('redo').disabled=!forward.length||mode!=='idle'
 }
 function commit(before,text){
  if(before===JSON.stringify(net()))return;
  back.push({data:before,text});if(back.length>75)back.shift();forward.length=0;
  api.changed(text);history()
 }
 function change(fn,text){
  if(!api.editable())return;
  const before=JSON.stringify(net());fn();commit(before,text);draw()
 }
 function step(next){
  if(!api.editable())return;
  const stack=next?forward:back,dest=next?back:forward;
  const rec=stack.pop();if(!rec)return;
  dest.push({data:JSON.stringify(net()),text:rec.text});api.project().net=JSON.parse(rec.data);
  cancel();sel=null;draw();api.changed((next?'重做 ':'撤销 ')+rec.text)
 }
 function place(p){
  const el=view.get(p.id);
  el.style.left=p.left+'px';el.style.top=p.top+'px';el.style.transform='rotate('+p.rotate+'deg)';
  for(const pin of pinCache[tag(p)]){
   const k=p.id+':'+pin.name,xy=mapPin(p,pin);cache.set(k,xy);
   const n=nodes.get(k);n.style.left=xy.x+'px';n.style.top=xy.y+'px'
  }
 }
 function draw(){
  tip.hidden=true;pointer=null;links=circuit(net());
  $('parts').replaceChildren();pins.replaceChildren();cache.clear();nodes.clear();view.clear();
  for(const p of [...net().parts].sort((a,b)=>Number(tag(b)==='breadboard-mini')-Number(tag(a)==='breadboard-mini'))){
   const el=document.createElement('div');el.className='part '+tag(p);el.dataset.part=p.id;
   el.style.width=kinds[tag(p)][1]+'px';el.style.height=kinds[tag(p)][2]+'px';el.append(visual(p));
   $('parts').append(el);view.set(p.id,el);
   for(const pin of pinCache[tag(p)]){
    const n=document.createElement('span');n.className='pin'+(tag(p)==='breadboard-mini'?' tiny':'');
    n.dataset.pin=p.id+':'+pin.name;pins.append(n);nodes.set(n.dataset.pin,n)
   }
   place(p)
  }
  const components=net().parts.filter(p=>tag(p)!=='breadboard-mini').map(partBox);
  for(const [key,n] of nodes)if(n.classList.contains('tiny')){
   const pos=cache.get(key);
   n.hidden=components.some(([x,y,w,h])=>Math.abs(pos.x-x)<w/2-2&&Math.abs(pos.y-y)<h/2-2)
  }
  $('counts').textContent=net().parts.length+' 个元件 · '+net().connections.length+' 条连接';
  history();select(sel);if(live)paint(live)
 }
 function route(w){
  const [a,b,,steps]=w;let start=cache.get(a),end=typeof b==='object'?b:cache.get(b);
  if(!start||!end)return [];
  const points=[start];let x=start.x,y=start.y;
  for(const segment of steps){
   if(segment[0]==='h')x+=+segment.slice(1);else y+=+segment.slice(1);
   points.push({x,y})
  }
  if(Math.abs(x-end.x)>.5&&Math.abs(y-end.y)>.5){
   if(!steps.length&&dist(start,end)>26){
    if(Math.abs(x-end.x)>Math.abs(y-end.y))points.push({x:(x+end.x)/2,y},{x:(x+end.x)/2,y:end.y});
    else points.push({x,y:(y+end.y)/2},{x:end.x,y:(y+end.y)/2});
   }else if(steps.at(-1)?.startsWith('h'))points.push({x,y:end.y});
   else points.push({x:end.x,y})
  }
  points.push(end);return points.filter((p,i)=>i===0||dist(points[i-1],p)>.04)
 }
 function trace(pts){
  if(!pts.length)return '';
  let d=`M${pts[0].x} ${pts[0].y}`;
  for(let i=1;i<pts.length-1;i++){
   const a=pts[i-1],b=pts[i],c=pts[i+1],n=dist(a,b),m=dist(b,c),r=Math.min(4,n/2,m/2);
   d+=` L${b.x+(a.x-b.x)*r/n} ${b.y+(a.y-b.y)*r/n}Q${b.x} ${b.y} ${b.x+(c.x-b.x)*r/m} ${b.y+(c.y-b.y)*r/m}`
  }
  return d+` L${pts.at(-1).x} ${pts.at(-1).y}`
 }
 function drawWires(){
  const connected=new Map();
  let html='';
  for(const [i,w] of net().connections.entries()){
   connected.set(w[0],w[2]);connected.set(w[1],w[2]);
   if(active?.index===i)continue;
   const d=trace(route(w));
   if(sel?.w===i)html+=`<path class="wire" d="${d}" stroke="#ff844b75" stroke-width="7.5"/>`;
   html+=`<path class="wire" d="${d}" stroke="#15273928" stroke-width="3.9" transform="translate(.5 1.1)"/><path class="wire" d="${d}" stroke="${w[2]}" stroke-width="3.2"/><path class="wire" d="${d}" stroke="#fff4" stroke-width=".75" transform="translate(-.3 -.5)"/><path class="hit" data-wire="${i}" d="${d}"/>`
  }
  if(active){
   const d=trace(route([active.from,active.to,'',active.path]));
   html+=`<path class="wire" d="${d}" stroke="${active.color}" stroke-width="2.7" stroke-dasharray="6 3"/>`
  }
  wires.innerHTML=html;
  for(const [id,n] of nodes){
   n.classList.toggle('used',connected.has(id));n.classList.toggle('start',active?.from===id);
   if(connected.has(id))n.style.setProperty('--dot',connected.get(id))
  }
 }
 function options(){
  const p=selected(),w=atWire();
  bar.hidden=!p&&!w||!!active||mode!=='idle'&&tagSafe(p)!=='potentiometer';
  if(bar.hidden)return;
  const btn=(a,name,ico)=>`<button data-a="${a}" title="${name}">${api.ic(ico)}</button>`;
  let h=`<span class="ref">${p?p.id:'导线'}</span>`;
  if(p){
   if(['led','pushbutton'].includes(tag(p))){
    h+='<select id="partcolor" aria-label="元件颜色">'+Object.entries({red:'红色',orange:'橙色',yellow:'黄色',green:'绿色',blue:'蓝色',purple:'紫色',white:'白色'}).map(([c,s])=>`<option value="${c}" ${c===p.attrs.color?'selected':''}>${s}</option>`).join('')+'</select>'
   }
   if(tag(p)==='resistor')h+=`<input id="ohms" type="number" min="1" max="10000000" aria-label="电阻阻值" value="${p.attrs.value}"> Ω`;
   if(tag(p)==='potentiometer')h+=`<input id="knob" type="range" aria-label="电位器读数" min="0" max="1023" value="${p.attrs.value}"><small id="vout">${p.attrs.value}</small>`;
   if(mode==='idle'){
    h+=btn('rotate','旋转 90° (R)','rotate');
    if(tag(p)!=='arduino-uno')h+=btn('duplicate','复制元件 (Ctrl+D)','copy');
    h+=btn('remove','删除元件 (Delete)','trash')
   }
  }else{
   h+=`<button data-a="color" title="导线颜色"><span class="swatch" style="background:${w[2]}"></span>${api.ic('down')}</button><button data-a="rewire" title="更换导线终点">改接</button>`+btn('remove','删除导线','trash')
  }
  bar.innerHTML=h;
  const high=p&&ty+partBox(p)[1]*zoom<92;
  bar.style.top=high?'auto':'11px';bar.style.bottom=high?'53px':'auto'
 }
 function tagSafe(p){return p&&tag(p)}
 function select(next){
  sel=next;
  for(const [id,el] of view)el.classList.toggle('selected',sel?.id===id);
  drawWires();options()
 }
 function cursor(e){
  const rect=stage.getBoundingClientRect();
  return {x:(e.clientX-rect.left-tx)/zoom,y:(e.clientY-rect.top-ty)/zoom}
 }
 function nearby(e){
  if(e.target.dataset?.pin)return e.target.dataset.pin;
  const p=cursor(e);
  let best=Math.max(4.7,7/zoom),at=null;
  for(const [k,pos] of cache){
   if(k===active?.from||nodes.get(k).hidden)continue;
   const d=dist(p,pos);if(d<best){best=d;at=k}
  }
  return at
 }
 function hover(k){
  if(pointer===k&&k)return;
  if(pointer)nodes.get(pointer)?.classList.remove('near');
  for(const n of pins.querySelectorAll('.related'))n.classList.remove('related');
  pointer=k;
  if(!k||!cache.get(k)){tip.hidden=true;return}
  const {x,y}=cache.get(k);nodes.get(k).classList.add('near');
  tip.textContent=label(k);tip.hidden=false;
  const pad=tip.offsetWidth/2+5;
  tip.style.left=Math.max(pad,Math.min(stage.clientWidth-pad,tx+x*zoom))+'px';
  tip.style.top=(ty+y*zoom<45?ty+y*zoom+44:ty+y*zoom-12)+'px';
  for(const [other,n] of nodes)if(other!==k&&links.connected(k,other))n.classList.add('related')
 }
 function cancel(){
  active=null;drag=null;guide.hidden=true;stage.classList.remove('wiring');hover(null);drawWires();options()
 }
 function begin(k,index=null){
  if(!api.editable())return;
  const w=index!==null?net().connections[index]:null;
  active={from:k,to:cache.get(k),path:[],index,color:w?.[2]||palette[col]};
  select(null);stage.classList.add('wiring');guide.hidden=false;
  guide.textContent='点引脚连接 · 点空白处转弯 · Esc 取消'
 }
 function finish(k){
  if(!active)return;
  if(active.from===k){cancel();return}
  const {from,index,color,path}=active;
  if(net().connections.some((w,i)=>i!==index&&[w[0],w[1]].includes(k)&&[w[0],w[1]].includes(from))){
   cancel();api.toast('这两个引脚已经连接');return
  }
  if(index===null&&net().connections.length>=250){cancel();api.toast('已达到 250 条连接');return}
  cancel();change(()=>{
   let ink=color;
   if(index===null&&!manualColor){
    if([from,k].some(n=>/:GND(\.|$)/.test(n)))ink=palette[5];
    else if([from,k].some(n=>/:(VCC|5V|3.3V)$/.test(n)))ink=palette[0]
   }
   const w=wire(from,k,ink,path);
   if(index!==null)net().connections[index]=w;else net().connections.push(w)
  },(index!==null?'改接 ':'连接 ')+from+' ↔ '+k)
 }
 function bend(e){
  if(active.path.length>=50){api.toast('单条导线最多 50 个转弯');return}
  const pts=route([active.from,cursor(e),'',active.path]);
  let p=cache.get(active.from),x=p.x,y=p.y;
  for(const part of active.path){if(part[0]==='v')y+=+part.slice(1);else x+=+part.slice(1)}
  const to=pts.at(-1),dx=round(to.x-x),dy=round(to.y-y);
  if(Math.abs(dx)>Math.abs(dy))active.path.push('h'+dx);else active.path.push('v'+dy);
  drawWires()
 }
 function sit(p){
  if(tag(p)==='breadboard-mini'||tag(p)==='arduino-uno')return 0;
  let added=0;
  for(const pin of pinCache[tag(p)]){
   const k=p.id+':'+pin.name;let best=4.8,ref=null;
   for(const [key,node] of nodes)if(node.classList.contains('tiny')){
    const d=dist(cache.get(key),cache.get(k));if(d<best){best=d;ref=key}
   }
   if(ref&&net().connections.length<250&&!net().connections.some(w=>w.slice(0,2).includes(k)&&w.slice(0,2).includes(ref))){
    net().connections.push(wire(k,ref,'#7f8999'));added++
   }
  }
  return added
 }
 function detach(p){
  const id=p.id+':';
  return net().connections.filter(([a,b])=>((a.startsWith(id)&&nodes.get(b).classList.contains('tiny'))||(b.startsWith(id)&&nodes.get(a).classList.contains('tiny')))&&dist(cache.get(a),cache.get(b))<5)
 }
 function release(){
  if(!held)return;
  const id=held;held=null;
  if(body(id))body(id).pressed=false;
  api.input({op:'button',id,down:false})
 }
 stage.addEventListener('pointerdown',e=>{
  if(e.target.closest('#floatBar,.zoom'))return;
  api.hidePop();stage.focus({preventScroll:true});
  if(e.button===2){cancel();select(null);return}
  const hit=e.target.dataset.pin||nearby(e);
  if((mode==='local'||mode==='replay')&&io(hit)>=0){api.probe(io(hit));return}
  if(active){if(hit)finish(hit);else bend(e);return}
  const id=e.target.closest('[data-part]')?.dataset.part;
  if(mode==='idle'&&hit&&e.button!==1){
   if(atWire()&&atWire().slice(0,2).includes(hit))begin(atWire().slice(0,2).find(v=>v!==hit),sel.w);
   else begin(hit);
   origin={x:e.clientX,y:e.clientY};return
  }
  if(e.target.dataset.wire!=null&&mode==='idle'&&e.button!==1){
   select({w:+e.target.dataset.wire});return
  }
  const p=get(id);
  if(p&&e.button!==1){
   if(mode!=='idle'){
    if(tag(p)==='pushbutton'&&mode==='local'){
     held=id;body(id).pressed=true;api.input({op:'button',id,down:true});return
    }
    if(tag(p)==='potentiometer'&&mode==='local'){
     select({id});drag={knob:p,start:e.clientX-e.clientY,value:+p.attrs.value};return
    }
    if(['pushbutton','potentiometer'].includes(tag(p)))api.toast('实时交互请使用本机仿真');
    return
   }
   select({id});
   if(!api.editable())return;
   drag={part:p,x:e.clientX,y:e.clientY,left:p.left,top:p.top,old:JSON.stringify(net()),auto:detach(p)}
  }else{
   select(null);drag={pan:true,x:e.clientX,y:e.clientY,left:tx,top:ty}
  }
 });
 function knob(p,v){
  p.attrs.value=String(Math.max(0,Math.min(1023,Math.round(v))));
  body(p.id).value=+p.attrs.value;
  if($('knob')){$('knob').value=p.attrs.value;$('vout').textContent=p.attrs.value}
  api.input({op:'knob',id:p.id,value:+p.attrs.value})
 }
 window.addEventListener('pointermove',e=>{
  if(drag){
   if(drag.knob){knob(drag.knob,drag.value+(e.clientX-e.clientY-drag.start)*5);return}
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(Math.hypot(dx,dy)<3&&!drag.moved)return;
   hover(null);drag.moved=true;fitAuto=false;
   if(drag.pan){tx=drag.left+dx;ty=drag.top+dy;transform();return}
   const p=drag.part;
   net().connections=net().connections.filter(w=>!drag.auto.includes(w));
   p.left=round(drag.left+dx/zoom);p.top=round(drag.top+dy/zoom);place(p);drawWires();return
  }
  if(!stage.contains(e.target)||e.target.closest('#floatBar,.zoom')){hover(null);return}
  const k=nearby(e);hover(k);
  if(active){active.to=k?cache.get(k):cursor(e);drawWires()}
 });
 window.addEventListener('pointerup',e=>{
  release();
  if(active&&origin&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>5&&stage.contains(e.target)){
   const k=nearby(e);if(k)finish(k)
  }
  origin=null;
  if(drag?.part&&drag.moved){
   const n=sit(drag.part);commit(drag.old,'移动 '+drag.part.id+(n?'，插入 '+n+' 个引脚':''));
   if(n)api.toast('已插入面包板 · '+n+' 个引脚');draw()
  }
  if(drag?.knob)api.changed('调节 '+drag.knob.id+' 至 '+drag.knob.attrs.value,false);
  drag=null
 });
 window.addEventListener('pointercancel',()=>{release();cancel()});
 window.addEventListener('blur',release);
 stage.addEventListener('contextmenu',e=>e.preventDefault());
 stage.addEventListener('wheel',e=>{
  if(e.target.closest('#floatBar'))return;
  e.preventDefault();const box=stage.getBoundingClientRect();scale(zoom*Math.exp(-Math.sign(e.deltaY)*.13),e.clientX-box.left,e.clientY-box.top)
 },{passive:false});
 bar.addEventListener('input',e=>{if(e.target.id==='knob')knob(selected(),e.target.value)});
 bar.addEventListener('change',e=>{
  const p=selected();if(!p)return;
  if(e.target.id==='knob'){api.changed('调节 '+p.id+' 至 '+p.attrs.value,false);return}
  if(e.target.id==='partcolor')change(()=>p.attrs.color=e.target.value,'更换 '+p.id+' 颜色');
  if(e.target.id==='ohms')change(()=>p.attrs.value=String(Math.max(1,Math.min(1e7,+e.target.value||220))),'电阻 '+p.id+' 调至 '+e.target.value+' Ω')
 });
 function add(k,pt){
  if(!api.editable())return;
  if(k==='arduino-uno'&&net().parts.some(p=>tag(p)===k)){api.toast('当前工程已有一块 Uno');return}
  if(net().parts.length>=64){api.toast('已达到 64 个元件');return}
  const x=(stage.clientWidth/2-tx)/zoom,y=(stage.clientHeight/2-ty)/zoom;
  const [,w,h]=kinds[k],occupied=net().parts.map(partBox);
  function vacant(){
   if(!occupied.length)return {x,y};
   const candidates=occupied.flatMap(([cx,cy,bw,bh])=>[
    {x:cx,y:cy-(bh+h)/2-32},{x:cx+(bw+w)/2+28,y:cy},
    {x:cx-(bw+w)/2-28,y:cy},{x:cx,y:cy+(bh+h)/2+32}
   ]);
   const distance=p=>Math.hypot(p.x-x,p.y-y+55);
   return candidates.filter(p=>!occupied.some(([cx,cy,bw,bh])=>
    Math.abs(p.x-cx)<(bw+w)/2+10&&Math.abs(p.y-cy)<(bh+h)/2+10
   )).sort((a,b)=>distance(a)-distance(b))[0]
  }
  const px=pt||vacant();
  const p=newPart(net(),k,px.x,px.y);cancel();sel={id:p.id};
  change(()=>net().parts.push(p),'添加 '+p.id);
  if(pt){const n=sit(p);if(n){api.changed('插入 '+n+' 个引脚');draw()}}
  if(!pt)fit()
 }
 function command(a,v){
  const p=selected(),w=atWire();
  if(a==='fit'){fit();return true}
  if(a==='plus'||a==='minus'||a==='resetzoom'){scale(a==='resetzoom'?1:zoom*(a==='plus'?1.25:.8));return true}
  if(a==='undo'||a==='redo'){step(a==='redo');return true}
  if(a==='add'){add(v);return true}
  if(a==='pickcolor'){
   manualColor=true;col=+v;$('colorDot').style.background=palette[col];
   if(active){active.color=palette[col];drawWires()}
   else if(w)change(()=>w[2]=palette[col],'修改导线颜色');
   return true
  }
  if(a==='cancel'){cancel();select(null);return true}
  if(mode!=='idle')return false;
  if(a==='remove'&&(p||w)){
   change(()=>{
    if(p){net().parts=net().parts.filter(x=>x!==p);net().connections=net().connections.filter(([a,b])=>![a,b].some(x=>x.startsWith(p.id+':')))}
    else net().connections.splice(sel.w,1);
    sel=null
   },p?'删除 '+p.id:'断开 '+w[0]+' ↔ '+w[1]);return true
  }
  if(a==='rotate'&&p){
   change(()=>{const old=detach(p);net().connections=net().connections.filter(w=>!old.includes(w));p.rotate=(p.rotate+90)%360;place(p);sit(p)},'旋转 '+p.id);return true
  }
  if(a==='duplicate'&&p&&tag(p)!=='arduino-uno'){
   if(net().parts.length>=64){api.toast('已达到 64 个元件');return true}
   const q=newPart(net(),tag(p),0,0);Object.assign(q,{left:p.left+27,top:p.top+28,attrs:{...p.attrs},rotate:p.rotate});
   change(()=>{net().parts.push(q);sel={id:q.id}},'复制 '+p.id+' 为 '+q.id);return true
  }
  if(a==='rewire'&&w){begin(w[0],sel.w);return true}
  return false
 }
 stage.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'});
 stage.addEventListener('drop',e=>{e.preventDefault();api.hidePop();const k=e.dataTransfer.getData('application/x-trace-part');if(Object.hasOwn(kinds,k))add(k,cursor(e))});
 function paint(state){
  live=state;
  if(pointer&&io(pointer)>=0)tip.textContent=label(pointer);
  for(const p of net().parts){
   const el=body(p.id);
   if(!el)continue;
   if(tag(p)==='led'){
    const val=state?.lights[p.id]||0;el.value=val>.001;el.brightness=Math.min(1,Math.sqrt(val));
    el.style.filter=val>.01?'drop-shadow(0 0 '+(3+8*Math.sqrt(val))+'px '+p.attrs.color+')':''
   }
   if(tag(p)==='arduino-uno'){el.ledPower=!!state;el.led13=state?.volts[13]>2.5;el.ledTX=!!state?.tx}
  }
 }
 function locking(m){
  cancel();select(null);mode=m;history();
  for(const el of view.values())el.classList.toggle('live',m==='local');
  if(m==='idle'){release();paint(null)}
 }
 function load(){
  active=null;sel=null;back.length=forward.length=0;mode='idle';live=null;draw();fit()
 }
 new ResizeObserver(()=>{if(fitAuto)fit()}).observe(stage);
 $('colorDot').style.background=palette[col];
 return {draw,fit,load,paint,locking,command,active:()=>!!active,color:()=>atWire()?.[2]||palette[col],replace(n){
  change(()=>{cancel();sel=null;api.project().net=n},'编辑 diagram.json');fit()
 }}
}
