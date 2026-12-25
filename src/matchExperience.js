import pack from './audioPack.json';
import { callerSound, callerPreview } from './dartsCaller.js';

const clips=new Map();
let voiceClip,holding=false,pending=[],retry=[],voiceRetry=null;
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
 const click=()=>{const actions=retry;retry=[];actions.forEach(fn=>fn());if(voiceRetry){const action=voiceRetry;voiceRetry=null;action()}};
 window.addEventListener('pointerdown',down,true);
 window.addEventListener('pointerup',up,true);
 window.addEventListener('pointercancel',up,true);
 window.addEventListener('click',click,true);
 return()=>{
  window.removeEventListener('pointerdown',down,true);window.removeEventListener('pointerup',up,true);
  window.removeEventListener('pointercancel',up,true);window.removeEventListener('click',click,true);
  holding=false;pending=[];retry=[];voiceRetry=null;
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
function speakFallback(text,arena){
 if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window))return;
 try{
  const speech=new SpeechSynthesisUtterance(text);
  speech.lang=arena?'en-GB':'it-IT';
  window.speechSynthesis.cancel();window.speechSynthesis.speak(speech);
 }catch{}
}
// Reuse one media element so mobile browsers retain its playback permission.
function playVoice(path,fallback,allowRetry=true){
 try{
  voiceClip ||= new Audio();
  voiceClip.pause();voiceClip.src=path;voiceClip.volume=1;
  window.speechSynthesis?.cancel();
  const result=voiceClip.play();
  return Promise.resolve(result).then(()=>true).catch(error=>{
   if(error.name==='AbortError')return false;
   if(error.name==='NotAllowedError'&&allowRetry){
    voiceRetry=()=>playVoice(path,fallback,false);return false;
   }
   fallback?.();return false;
  });
 }catch{fallback?.();return Promise.resolve(false)}
}
export function announceScore({score,bust,win,is180,style,zone,number,bySector}){
 dispatch(()=>{
  const caller=style==='caller'?callerSound({score,bust,win,is180,zone,number},bySector):null;
  if(caller){playVoice(caller,null);return}
  const arena=style==='arena'||style==='caller',language=arena?'en':'it',event=win?'win':bust?'bust':is180?'180':null;
  const custom=event?pack.voiceEvents?.[event]:pack.scores?.[score];
  const key=event||(Number.isInteger(score)&&score>=0&&score<=60?String(score):null);
  const text=arena?(win?'Game shot!':bust?'No score!':is180?'One hundred and eighty!':score+' points.'):
   (win?'Vittoria!':bust?'Fuori punteggio.':is180?'Centottanta!':score+' punti.');
  const path=typeof custom==='string'&&custom.startsWith('/audio/')?custom:key?'/audio/voice/'+language+'/'+key+'.wav':null;
  if(path)playVoice(path,()=>speakFallback(text,arena));else speakFallback(text,arena);
 });
}
export function announceCallerTurn(score){
 const clip=callerSound({score},false);
 if(clip)dispatch(()=>playVoice(clip,null));
}
export async function testSound(){
 try{await playFile('/audio/bull.wav');return true}catch{return false}
}
export async function testVoice(style){
 const caller=style==='caller'?callerPreview():null;
 if(caller)return playVoice(caller,null,false);
 const arena=style==='arena'||style==='caller';
 return playVoice('/audio/voice/'+(arena?'en':'it')+'/180.wav',null,false);
}
export function readAudioSettings(){
 try{const s=JSON.parse(localStorage.getItem('darts.audioSettings')||'{}');const migrated=s.arthurDefault===true;return {arthurDefault:true,sound:s.sound!==false,voice:migrated?s.voice!==false:true,style:migrated&&['it','arena','caller'].includes(s.style)?s.style:'caller',bySector:s.bySector===true,turnTotal:s.turnTotal!==false}}
 catch{return {arthurDefault:true,sound:true,voice:true,style:'caller',bySector:false,turnTotal:true}}
}
