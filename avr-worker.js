import {CPU,avrInstruction,AVRIOPort,AVRTimer,portBConfig,portCConfig,portDConfig,
        timer0Config,timer1Config,timer2Config,PinState} from '/avr8js/index.js';

self.onmessage=({data})=>{
  try {
    const program=new Uint16Array(16384);
    const bytes=Uint8Array.from(atob(data.flash),ch=>ch.charCodeAt(0));
    new Uint8Array(program.buffer).set(bytes);
    const cpu=new CPU(program,2048);
    const b=new AVRIOPort(cpu,portBConfig);
    const d=new AVRIOPort(cpu,portDConfig);
    new AVRIOPort(cpu,portCConfig);
    new AVRTimer(cpu,timer0Config);
    new AVRTimer(cpu,timer1Config);
    new AVRTimer(cpu,timer2Config);
    // A released switch floats, so D2 follows the firmware's internal pull-up.
    if(data.button)d.addListener(()=>d.setPin(2,cpu.cycles<4000000&&d.pinState(2)===PinState.InputPullUp));
    let pressed=false;
    function runTo(ms){
      const end=Math.round(ms*16000);
      while(cpu.cycles<end){
        avrInstruction(cpu);
        cpu.tick()
      }
    }
    const samples=data.times.map(ms=>{
      if(data.button&&!pressed&&ms>250){
        runTo(250);d.setPin(2,false);pressed=true;
      }
      runTo(ms);
      const row={};
      for(const n of data.pins){
        const port=n<8?d:b;
        const k=n%8;
        const state=port.pinState(k);
        row[n]=state===PinState.High?1:state===PinState.Low?0:
          data.button&&n===2?(pressed?0:state===PinState.InputPullUp?1:null):null;
      }
      return row;
    });
    self.postMessage({samples,cycles:cpu.cycles})
  } catch(e){
    self.postMessage({error:'AVR8js 执行失败。'+e.message})
  }
};
