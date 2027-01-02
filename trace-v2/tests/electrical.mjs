import {circuit} from '../web/nets.js';
import assert from 'node:assert/strict';
const uno={id:'m',type:'wokwi-arduino-uno'};
const part=(id,type,value)=>({type:'wokwi-'+type,id,attrs:{value}});
const bread=part('board','breadboard-mini'),led=part('l','led'),sw=part('s','pushbutton');
const run=(parts,wires,down=[])=>circuit({parts:[uno,...parts],connections:wires},down);
const idle=Array(20).fill(2),pins=idle.slice();pins[2]=1;
let c=run([bread,led],[['m:2','board:1t.b'],['board:1t.d','l:A'],['l:C','m:GND.3']]);
assert.equal(c.evaluate(pins).lights.l,1);assert.equal(c.connected('board:1b.f','l:A'),false);
assert.equal(c.connected('board:1t.a','m:2'),true);assert.equal(c.connected('m:GND.2','l:C'),true);
assert.equal(c.evaluate(idle).lights.l,0);
const resistor=(name,v)=>part(name,'resistor',v);
function intensity(ohms){
 return run([led,resistor('r',ohms)],[['m:2','r:1'],['r:2','l:A'],['l:C','m:GND.2']]).evaluate(pins).lights.l
}
assert.ok(intensity(10000)<intensity(1000)&&intensity(1000)<intensity(220));
c=run([resistor('a',1000),resistor('b',3000)],[['m:5V','a:1'],['a:2','m:A1'],['m:A1','b:1'],['b:2','m:GND.1']]);
assert.ok(Math.abs(c.evaluate(idle).volts[15]-3.75)<1e-6);
assert.equal(run([],[['m:5V','m:GND.2']]).evaluate(idle).short,true);
const btn=(pressed=[])=>run([sw],[['m:4','s:1.l'],['s:2.r','m:GND.3']],pressed);
pins[4]=3;assert.equal(btn().evaluate(pins).volts[4],5);assert.equal(btn(['s']).evaluate(pins).volts[4],0);
console.log('OK: breadboard, ground, floating, brightness, divider, rail conflict, pull-up and switch');
