export const kinds={
 'arduino-uno':['Arduino Uno',274.31,201.59],led:['LED 灯',40,50],
 resistor:['电阻',59.125,11.33],pushbutton:['按钮',67.28,45.34],
 potentiometer:['电位器',75.58,75.58],'breadboard-mini':['迷你面包板',242,166]
};
export const palette=['#dc3f37','#ef8c1e','#18a471','#3173dc','#864bcb','#353e4c','#e05296','#15a7bb','#955938','#7f8999','#f4c321','#f0f2f6'];
export const tag=p=>p.type.slice(6);
export const key=()=>crypto.randomUUID();
export const part=(type,id,left,top,attrs={},rotate=0)=>({type:'wokwi-'+type,id,left,top,attrs,rotate});
export const wire=(a,b,color='#18a471',path=[])=>[a,b,color,path];
export const board=(parts=[],connections=[])=>({version:1,editor:'wokwi',author:'循迹',parts,connections});
export const pinCache={};
export const round=x=>Math.round(x*10)/10;
export const blank=()=>'void setup() {\n  \n}\n\nvoid loop() {\n  \n}\n';
const names={'arduino-uno':'uno','breadboard-mini':'bb',led:'led',pushbutton:'btn',resistor:'r',potentiometer:'pot'};
export function newPart(net,k,x,y){
 let num=1;
 while(net.parts.some(p=>p.id===names[k]+num))num++;
 const attrs={led:{color:'red'},resistor:{value:'220'},potentiometer:{value:'512'},pushbutton:{color:'green'}};
 return part(k,names[k]+num,round(x-kinds[k][1]/2),round(y-kinds[k][2]/2),attrs[k]||{})
}
export function breadPins(){
 const arr=[];
 for(let n=1;n<=17;n++)for(let j=0;j<10;j++){
  arr.push({name:n+(j<5?'t.':'b.')+'abcdefghij'[j],x:25+(n-1)*12,y:18+12*j+(j>4?23:0)})
 }
 return arr
}
pinCache['breadboard-mini']=breadPins();
for(const k of Object.keys(kinds))if(!pinCache[k])pinCache[k]=document.createElement('wokwi-'+k).pinInfo;
export function boardFace(){
 let t='<svg width="242" height="166" viewBox="0 0 242 166" xmlns="http://www.w3.org/2000/svg"><rect y="2" width="242" height="164" rx="7" fill="#bcc2c9"/><rect x=".6" y=".6" width="240.8" height="162" rx="7" fill="#fefefd" stroke="#cbd0d6"/><rect x="4" y="76" width="234" height="15" rx="3" fill="#e9ecf0"/><path d="M5 77h232" stroke="#d6dbe0"/>';
 for(const p of breadPins()){
  t+='<rect x="'+(p.x-3)+'" y="'+(p.y-3)+'" width="6" height="6" rx="1" fill="#d1d4d6"/><rect x="'+(p.x-1.9)+'" y="'+(p.y-2)+'" width="3.8" height="3.7" rx=".5" fill="#69717d"/>';
  if(p.name.endsWith('.a'))for(const y of [10,159])t+='<text x="'+p.x+'" y="'+y+'" font-size="6.5" font-family="Arial" text-anchor="middle" fill="#85919f">'+p.name.split('t')[0]+'</text>';
  if(p.x===25)for(const x of [10,232])t+='<text x="'+x+'" y="'+(p.y+2)+'" font-size="7" text-anchor="middle" fill="#7a8796" font-family="Arial">'+p.name.at(-1)+'</text>'
 }
 return t+'</svg>'
}
export function visual(p){
 if(tag(p)==='breadboard-mini'){
  const box=document.createElement('div');box.innerHTML=boardFace();return box.firstElementChild
 }
 const el=document.createElement(p.type);
 for(const [key,val] of Object.entries(p.attrs))if(['value','color'].includes(key))el[key]=tag(p)==='potentiometer'?+val:val;
 if(tag(p)==='arduino-uno')el.ledPower=false;
 return el
}
export function mapPin(p,pin){
 const [,w,h]=kinds[tag(p)],rad=(p.rotate||0)*Math.PI/180;
 const c=Math.cos(rad),s=Math.sin(rad);
 return {x:round(p.left+w/2+(pin.x-w/2)*c-(pin.y-h/2)*s),y:round(p.top+h/2+(pin.x-w/2)*s+(pin.y-h/2)*c)}
}
export function checkNet(n){
 if(!Array.isArray(n?.parts)||!Array.isArray(n?.connections)||n.parts.length>64||n.connections.length>250)throw Error('工程需要 parts、connections 数组。最多 64 个元件、250 条导线。');
 const ids=new Set(),pins=new Set(),parts=[];
 for(const p of n.parts){
  if(!p||typeof p.type!=='string'||!p.type.startsWith('wokwi-')||!Object.hasOwn(kinds,tag(p)))throw Error('不支持的元件 '+p?.type);
  if(typeof p.id!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,23}$/.test(p.id)||ids.has(p.id)||p.id==='traceprobe')throw Error('元件 ID 为空、无效或重复。');
  if(!Number.isFinite(p.left)||!Number.isFinite(p.top)||Math.max(Math.abs(p.left),Math.abs(p.top))>10000||![0,90,180,270,-90,-180,-270].includes(p.rotate||0))throw Error('位置或角度无效，旋转请用 90° 的倍数。');
  ids.add(p.id);
  for(const pin of pinCache[tag(p)])pins.add(p.id+':'+pin.name);
  const attrs={};
  if(['led','pushbutton'].includes(tag(p)))attrs.color=['red','blue','purple','orange','white','yellow','green'].includes(p.attrs?.color)?p.attrs.color:'red';
  if(tag(p)==='resistor')attrs.value=String(Math.max(1,Math.min(1e7,Number(p.attrs?.value)||220)));
  if(tag(p)==='potentiometer')attrs.value=String(Math.min(1023,Math.max(0,Number(p.attrs?.value)||0)));
  parts.push(part(tag(p),p.id,p.left,p.top,attrs,((p.rotate||0)+360)%360))
 }
 if(parts.filter(p=>tag(p)==='arduino-uno').length>1)throw Error('当前每个工程支持一块 Uno。');
 const wires=n.connections.map(w=>{
  const [a,b,c,path]=w;
  if(!pins.has(a)||!pins.has(b)||a===b)throw Error('请核对连接 '+a+' → '+b);
  const color=/^(#[\da-f]{6}|red|black|blue|green|orange|gray|purple|brown|yellow|white|pink|cyan)$/i.test(c)?c:'#18a471';
  if(!Array.isArray(path)||path.length>50||!path.every(x=>/^[vh]-?\d{1,5}(\.\d{1,3})?$/.test(x)))throw Error('走线段使用 h 或 v 加距离的格式。');
  return wire(a,b,color,path)
 });
 return board(parts,wires)
}
export function starter(kind='chase'){
 const res={id:key(),name:'空白工程',goal:'',code:blank(),net:board([part('arduino-uno','uno',0,0)]),messages:[],logs:[]};
 if(kind==='chase'){
  res.name='四灯流水灯';
  res.goal='让四盏 LED 从左到右轮流点亮，每次只亮一盏。观察串口输出和亮灯顺序是否一致。';
  res.code=`// 从左到右的四盏 LED
const byte leds[] = {5, 4, 3, 2};
const int interval = 500;

void setup() {
  Serial.begin(9600);

  for (byte pin : leds) {
    pinMode(pin, OUTPUT);
  }
}

void loop() {
  for (int i = 0; i < 4; i++) {
    digitalWrite(leds[i], HIGH);

    Serial.print("LED ");
    Serial.println(i + 1);

    delay(interval);
    digitalWrite(leds[i], LOW);
  }
}
`;
  const parts=[part('arduino-uno','uno',0,286),part('breadboard-mini','bb1',16,44)],wires=[];
  for(let i=0;i<4;i++){
   const j=i+1,n=3+4*i,cx=16+25+(n-1)*12;
   parts.push(part('led','led'+j,cx-14,20,{color:['red','orange','green','blue'][i]}));
   parts.push(part('resistor','r'+j,cx+12-29.56,121.84,{value:'220'},90));
   wires.push(wire('led'+j+':C','bb1:'+n+'t.a',palette[5]),wire('led'+j+':A','bb1:'+(n+1)+'t.a',palette[i]),
    wire('r'+j+':1','bb1:'+(n+1)+'t.d',palette[i]),wire('r'+j+':2','bb1:'+(n+1)+'b.g',palette[i]),
    wire('bb1:'+(n+1)+'b.j','uno:'+(5-i),palette[i],['v'+(74-i*15),'h'+round(208+i*9.5-cx-12)]));
   if(i)wires.push(wire('bb1:'+(n-4)+'t.b','bb1:'+n+'t.b',palette[5]))
  }
  wires.push(wire('bb1:3t.c','uno:GND.1',palette[5],['h-65','v153','h115.5']));
  res.net=board(parts,wires);
 }else if(kind==='button'){
  res.name='按钮指示灯';res.goal='按住按钮时点亮指示灯，松开后熄灭。';
  res.code=`const int button = 2;
const int led = 8;

void setup() {
  Serial.begin(9600);
  pinMode(button, INPUT_PULLUP);
  pinMode(led, OUTPUT);
}

void loop() {
  int level = digitalRead(button);
  digitalWrite(led, level == LOW);
  Serial.println(level);
  delay(100);
}
`;
  res.net=board([part('arduino-uno','uno',0,195),part('pushbutton','btn1',204,37,{color:'green'}),part('led','led1',66,0,{color:'blue'}),part('resistor','r1',126,92,{value:'330'},90)],
   [wire('btn1:1.r','uno:2',palette[2],['v89','h-34.5']),wire('btn1:2.l','uno:GND.1',palette[5],['h-88.5']),wire('led1:C','uno:GND.1',palette[5],['v27','h34.5']),wire('led1:A','r1:1',palette[3],['h64.56']),wire('r1:2','uno:8',palette[3],['v29','h17.4'])]);
 }else if(kind==='pot'){
  res.name='电位器调光';res.goal='拖动旋钮并观察指示灯亮度和串口读数。';
  res.code=`const int light = 9;

void setup() {
  Serial.begin(9600);
  pinMode(light, OUTPUT);
}

void loop() {
  int sample = analogRead(A0);
  analogWrite(light, sample / 4);
  Serial.println(sample);
  delay(120);
}
`;
  res.net=board([part('arduino-uno','uno',0,147),part('potentiometer','pot1',137,376,{value:'480'}),part('led','led1',130,-10,{color:'red'}),part('resistor','r1',133,77,{value:'220'},90)],
   [wire('pot1:GND','uno:GND.2',palette[5],['v22','h-60','v-107','h63.5']),wire('pot1:SIG','uno:A0',palette[2],['v34','h65','v-115','h-33']),wire('pot1:VCC','uno:5V',palette[0],['v47','h-96','v-116','h69']),wire('led1:C','uno:GND.1',palette[5],['h-29.5']),wire('led1:A','r1:1',palette[0]),wire('r1:2','uno:9',palette[0])]);
 }
 return res
}
