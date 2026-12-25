import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const directory=fileURLToPath(new URL('../public/audio/',import.meta.url));
mkdirSync(directory,{recursive:true});
const rate=22050;
for(const [name,duration] of Object.entries({hit:.17,miss:.2,bull:.65,'180':1.1,win:1.5})){
 const count=Math.floor(rate*duration),wav=Buffer.alloc(44+count*2);
 wav.write('RIFF',0);wav.writeUInt32LE(36+count*2,4);wav.write('WAVEfmt ',8);
 wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
 wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);
 wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(count*2,40);
 let low=0,seed=420;
 for(let i=0;i<count;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const noise=seed/2147483648-1,t=i/rate;low+=.24*(noise-low);
  const crowd=(noise-low)*Math.pow(Math.sin(Math.PI*Math.min(1,t/duration)),1.4);
  const impact=Math.sin(2*Math.PI*(110*t+35*(1-Math.exp(-30*t))/30))*Math.exp(-32*t);
  const click=noise*Math.exp(-70*t);
  const value=name==='hit'?.58*impact+.23*click:name==='miss'?.35*impact+.18*click:.55*impact+.23*click+.46*crowd;
  wav.writeInt16LE(Math.round(Math.max(-.95,Math.min(.95,value))*32767),44+i*2);
 }
 writeFileSync(directory+name+'.wav',wav);
}
