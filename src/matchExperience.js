import pack from './audioPack.json';

const clips=new Map();
let voiceClip,holding=false,pending=[],retry=[];
function clipAt(path){
 if(!clips.has(path)){const audio=new Audio(path);audio.preload='auto';clips.set(path,audio)}
 return clips.get(path);
}
function playFile(path){
 const audio=clipAt(path);
 audio.pause();audio.currentTime=0;audio.volume=1;
 return audio.play();
}
function dispatch(action){
 if(holding){pending.push(action);return}
 action();
}
export function installAudioGestures(){
 const down=()=>{holding=true};
 const up=()=>{holding=false;const actions=pending;pending=[];actions.forEach(fn=>fn())};
 const click=()=>{const actions=retry;retry=[];actions.forEach(fn=>fn())};
 window.addEventListener('pointerdown',down,true);
 window.addEventListener('pointerup',up,true);
 window.addEventListener('pointercancel',up,true);
 window.addEventListener('click',click,true);
 return()=>{
  window.removeEventListener('pointerdown',down,true);window.removeEventListener('pointerup',up,true);
  window.removeEventListener('pointercancel',up,true);window.removeEventListener('click',click,true);
  holding=false;pending=[];retry=[];
  for(const audio of clips.values())audio.pause();
  window.speechSynthesis?.cancel();
 };
}
function safePlay(path,fallback,canRetry=true){
 try{
  const result=playFile(path);
  result?.catch(error=>{
   if(canRetry&&error.name==='NotAllowedError'){retry.push(()=>safePlay(path,fallback,false));return}
   fallback?.();
  });
 }catch{fallback?.()}
}
export function playCue(kind){
 dispatch(()=>{
  const fallback='/audio/'+kind+'.wav',custom=pack.effects?.[kind];
  if(typeof custom==='string'&&custom.startsWith('/audio/'))safePlay(custom,()=>safePlay(fallback));
  else safePlay(fallback);
 });
}
function speak(text,arena){
 if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window))return;
 try{
  const speech=new SpeechSynthesisUtterance(text);
  speech.lang=arena?'en-GB':'it-IT';speech.rate=arena?.82:.95;speech.pitch=arena?.85:1;
  const prefix=arena?'en-gb':'it';
  const voice=window.speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith(prefix));
  if(voice)speech.voice=voice;
  voiceClip?.pause();window.speechSynthesis.cancel();window.speechSynthesis.speak(speech);
 }catch{}
}
export function announceScore({score,remaining,bust,win,is180,player,style}){
 dispatch(()=>{
  const arena=style==='arena',event=win?'win':bust?'bust':is180?'180':null;
  const path=event?pack.voiceEvents?.[event]:pack.scores?.[score];
  const text=arena?(win?'Game shot! '+player+' wins!':bust?'No score!':is180?'One hundred and eighty!':score+' points. '+remaining+' remaining.'):
   (win?player+', vittoria!':bust?'Fuori punteggio. Turno annullato.':is180?'Centottanta!':score+' punti. Restano '+remaining+'.');
  if(typeof path==='string'&&path.startsWith('/audio/')){
   voiceClip?.pause();voiceClip=clipAt(path);window.speechSynthesis?.cancel();safePlay(path,()=>speak(text,arena));
  }else speak(text,arena);
 });
}
export async function testSound(){
 try{await playFile('/audio/bull.wav');return true}catch{return false}
}
export function testVoice(style){
 if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window))return false;
 speak(style==='arena'?'One hundred and eighty!':'Centottanta!',style==='arena');return true;
}
export function readAudioSettings(){
 try{const s=JSON.parse(localStorage.getItem('darts.audioSettings')||'{}');return {sound:s.sound!==false,voice:s.voice===true,style:s.style==='it'?'it':'arena'}}
 catch{return {sound:true,voice:false,style:'arena'}}
}
