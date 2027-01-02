// A node is a conductor. Empty breadboard holes are connected in five-hole strips.
// Resistors are separate edges, so a pull-up never overrides a direct switch to ground.
export function circuit(project,pressed=[]){
 const parent=new Map(),parts=project.parts;
 function root(k){
  let n=k;
  while(parent.has(n)&&n!==parent.get(n))n=parent.get(n);
  if(!parent.has(n))parent.set(n,n);
  if(k!==n)parent.set(k,n);
  return n
 }
 const join=(a,b)=>{const x=root(a),y=root(b);if(x!==y)parent.set(y,x)};
 for(const [a,b] of project.connections)join(a,b);
 for(const p of parts){
  const k=p.id+':';
  if(p.type==='wokwi-breadboard-mini'){
   for(let n=1;n<=17;n++)for(const [side,rows] of [['t','abcde'],['b','fghij']]){
    const ref=k+n+side+'.';
    for(const r of rows)join(ref+rows[0],ref+r)
   }
  }else if(p.type==='wokwi-pushbutton'){
   join(k+'1.l',k+'1.r');join(k+'2.l',k+'2.r');
   if(pressed.includes(p.id))join(k+'1.l',k+'2.l')
  }else if(p.type==='wokwi-arduino-uno'){
   join(k+'GND.1',k+'GND.2');join(k+'GND.2',k+'GND.3');
   join(k+'A4.2',k+'A4');join(k+'A5.2',k+'A5')
  }
 }
 const board=parts.find(p=>p.type==='wokwi-arduino-uno');
 const uno=(board?.id||'uno')+':';
 const pins=Array.from({length:20},(_,n)=>root(uno+(n<14?n:'A'+(n-14))));
 const rails=[[root(uno+'GND.1'),0],[root(uno+'5V'),5],[root(uno+'3.3V'),3.3]];
 const edges=[],leds=[],pots=[];
 for(const p of parts){
  const node=x=>root(p.id+':'+x);
  if(p.type==='wokwi-resistor')edges.push([node('1'),node('2'),Number(p.attrs.value)||1]);
  if(p.type==='wokwi-led')leds.push([p.id,node('A'),node('C')]);
  if(p.type==='wokwi-potentiometer')pots.push([p.id,node('GND'),node('SIG'),node('VCC'),+p.attrs.value])
 }
 const active=new Set(project.connections.flatMap(w=>w.slice(0,2)));
 const groups=new Map();
 for(const key of active){
  const k=root(key);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(key)
 }
 const neighbors=new Map();
 for(const [a,b,r] of edges){
  if(!neighbors.has(a))neighbors.set(a,[]);
  if(!neighbors.has(b))neighbors.set(b,[]);
  neighbors.get(a).push([b,r]);neighbors.get(b).push([a,r]);
 }
 // Conductance equations for driven resistor networks. Only unknown node voltages
 // are included. Floating components never enter the matrix.
 function divider(src,drive){
  const nodes=[...neighbors.keys()].filter(n=>src.has(n)&&drive.get(n)?.[1]!==0);
  if(!nodes.length)return;
  const N=nodes.length,index=new Map(nodes.map((n,i)=>[n,i]));
  const A=nodes.map((key,i)=>{
   const row=new Float64Array(N+1),source=drive.get(key);
   if(source){row[i]=1/source[1];row[N]=source[0]/source[1]}
   for(const [other,r] of neighbors.get(key)){
    if(other===key)continue;
    row[i]+=1/r;
    if(index.has(other))row[index.get(other)]-=1/r;
    else row[N]+=src.get(other)[0]/r
   }
   return row
  });
  for(let j=0;j<N;j++){
   if(Math.abs(A[j][j])<1e-14)return;
   for(let i=j+1;i<N;i++)if(A[i][j]){
    const f=A[i][j]/A[j][j];
    for(let k=j;k<=N;k++)A[i][k]-=f*A[j][k]
   }
  }
  for(let i=N-1;i>=0;i--){
   let v=A[i][N];
   for(let k=i+1;k<N;k++)v-=A[i][k]*src.get(nodes[k])[0];
   src.get(nodes[i])[0]=v/A[i][i]
  }
 }
 function evaluate(states,knobs={}){
  const src=new Map(),q=[],drive=new Map();
  let short=false;
  function set(k,v,cost=0,source=true){
   if(source&&(!drive.has(k)||drive.get(k)[1]>cost))drive.set(k,[v,cost]);
   const prev=src.get(k);
   if(prev&&cost===0&&prev[1]===0&&Math.abs(prev[0]-v)>1)short=true;
   if(prev&&prev[1]<=cost)return;
   src.set(k,[v,cost]);q.push(k)
  }
  for(const a of rails)set(...a);
  for(let i=0;i<pins.length;i++){
   const v=states[i];
   if(v===1||v===0)set(pins[i],5*v);
   if(v===3)set(pins[i],5,30000)
  }
  function spread(){
   while(q.length){
    const k=q.pop(),[v,cost]=src.get(k);
    for(const [next,r] of neighbors.get(k)||[])set(next,v,cost+r,false)
   }
  }
  spread();divider(src,drive);
  const V=node=>src.get(node)?.[0];
  for(const [id,lo,out,hi,value] of pots){
   const a=V(lo),b=V(hi);
   if(a!=null&&b!=null)set(out,a+(b-a)*(knobs[id]??value)/1023,5)
  }
  if(pots.length){spread();divider(src,drive)}
  const lights={};
  for(const [id,a,c] of leds){
   const delta=V(a)-V(c);
   // Relative brightness for a single series LED branch, normalized to 220 Ω.
   // LED loading of other branches and thermal effects are outside this model.
   const resistance=(src.get(a)?.[1]||0)+(src.get(c)?.[1]||0);
   lights[id]=delta>1.8?Math.min(1,(delta-1.8)/3.2*220/Math.max(1,resistance)):0
  }
  return {volts:pins.map(V),lights,short}
 }
 return {evaluate,groups:[...groups.values()],leds,connected:(a,b)=>root(a)===root(b)}
}
