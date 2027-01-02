import {CPU,avrInstruction,AVRIOPort,AVRTimer,portBConfig,portCConfig,portDConfig,timer0Config,timer1Config,timer2Config,AVRUSART,usart0Config,AVRADC,adcConfig} from '/avr8js/index.js';
import {circuit} from './nets.js';

const freq=16000000;
let cpu,b,c,d,adc,serial,net,project,paused=false,knobs={},pressed=new Set();
let emit=[],rx=[],pins=[],values,levels={},duties={},start=0,prior=0;
const decoder=new TextDecoder();
const port=i=>i<8?d:i<14?b:c,bit=i=>i<14?i%8:i-14;
function account(){
 const dt=cpu.cycles-prior;
 for(const id in levels)if(levels[id])duties[id]=(duties[id]||0)+dt*levels[id];
 prior=cpu.cycles
}
function signal(){
 account();
 for(let i=0;i<20;i++)pins[i]=port(i).pinState(bit(i));
 values=net.evaluate(pins,knobs);levels=values.lights;
 for(let i=0;i<20;i++){
  if(pins[i]>1)port(i).setPin(bit(i),values.volts[i]>=2.5);
  if(i>=14)adc.channelValues[i-14]=values.volts[i]??0
 }
}
function run(){
 if(paused)return;
 const t=performance.now(),end=cpu.cycles+freq*.016;
 while(cpu.cycles<end){
  avrInstruction(cpu);cpu.tick()
 }
 account();
 const lights={},span=cpu.cycles-start;
 for(const id in levels)lights[id]=Math.min(1,(duties[id]||0)/span);
 const text=emit.length?decoder.decode(Uint8Array.from(emit),{stream:true}):'';
 emit=[];duties={};start=cpu.cycles;
 postMessage({ms:cpu.cycles/16000,lights,short:values.short,volts:values.volts,text,baud:serial.txEnable?serial.baudRate:0});
 setTimeout(run,Math.max(0,16-(performance.now()-t)))
}
function nextByte(){
 if(rx.length&&!serial.rxBusy&&serial.rxEnable)serial.writeByte(rx.shift())
}
onmessage=({data:m})=>{
 if(m.op==='start'){
  project=m.project;net=circuit(project);
  const flash=new Uint16Array(16384);
  new Uint8Array(flash.buffer).set(Uint8Array.from(atob(m.flash),c=>c.charCodeAt(0)));
  cpu=new CPU(flash,2048);
  b=new AVRIOPort(cpu,portBConfig);c=new AVRIOPort(cpu,portCConfig);d=new AVRIOPort(cpu,portDConfig);
  for(const cfg of [timer0Config,timer1Config,timer2Config])new AVRTimer(cpu,cfg);
  adc=new AVRADC(cpu,adcConfig);serial=new AVRUSART(cpu,usart0Config,freq);
  serial.onByteTransmit=v=>emit.push(v);serial.onRxComplete=nextByte;
  for(const p of [b,c,d])p.addListener(signal);
  signal();run()
 }else if(m.op==='button'){
  if(m.down)pressed.add(m.id);else pressed.delete(m.id);
  net=circuit(project,[...pressed]);signal()
 }else if(m.op==='knob'){knobs[m.id]=m.value;signal()}
 else if(m.op==='send'){rx.push(...new TextEncoder().encode(m.text));nextByte()}
 else if(m.op==='pause'){paused=true}
 else if(m.op==='resume'&&paused){paused=false;run()}
};
