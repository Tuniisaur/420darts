import pack from './audioPack.json';

let audioContext, voiceClip;
function playRecording(path, fallback, isVoice=false) {
 if(typeof path!=='string'||!path.startsWith('/audio/'))return false;
 try {
  const audio=new Audio(path);
  if(isVoice){voiceClip?.pause();voiceClip=audio}
  audio.play().catch(()=>fallback?.());
  return true;
 } catch {return false}
}

// Original arena ambience synthesized locally when no licensed effect is configured.
function arenaEffect(kind) {
 try {
  const Context=window.AudioContext||window.webkitAudioContext;
  if(!Context)return;
  audioContext ||= new Context();
  if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
  const ctx=audioContext, start=ctx.currentTime+.015;
  const duration=kind==='win'?1.45:kind==='180'?1.05:.52;
  const length=Math.ceil(ctx.sampleRate*duration),buffer=ctx.createBuffer(1,length,ctx.sampleRate),samples=buffer.getChannelData(0);
  for(let i=0;i<length;i++)samples[i]=Math.random()*2-1;
  const noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
  noise.buffer=buffer;filter.type='bandpass';filter.frequency.value=kind==='bull'?1500:950;filter.Q.value=.7;
  gain.gain.setValueAtTime(.001,start);gain.gain.exponentialRampToValueAtTime(.13,start+.08);
  gain.gain.exponentialRampToValueAtTime(.001,start+duration);
  noise.connect(filter);filter.connect(gain);gain.connect(ctx.destination);noise.start(start);noise.stop(start+duration);
  const thump=ctx.createOscillator(),pulse=ctx.createGain();
  thump.type='triangle';thump.frequency.setValueAtTime(150,start);thump.frequency.exponentialRampToValueAtTime(65,start+.16);
  pulse.gain.setValueAtTime(.12,start);pulse.gain.exponentialRampToValueAtTime(.001,start+.2);
  thump.connect(pulse);pulse.connect(ctx.destination);thump.start(start);thump.stop(start+.21);
 }catch{/* Audio is optional when unavailable on the device. */}
}
export function playCue(kind) {
 if(!playRecording(pack.effects?.[kind],()=>arenaEffect(kind)))arenaEffect(kind);
}
function speak(text,arena) {
 if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window))return;
 try {
  const speech=new SpeechSynthesisUtterance(text);
  speech.lang=arena?'en-GB':'it-IT';speech.rate=arena?.82:.95;speech.pitch=arena?.85:1;
  const prefix=arena?'en-gb':'it';
  const voice=window.speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith(prefix));
  if(voice)speech.voice=voice;
  voiceClip?.pause();window.speechSynthesis.cancel();window.speechSynthesis.speak(speech);
 }catch{/* Speech depends on the installed system voices. */}
}
export function announceScore({score,remaining,bust,win,is180,player,style}) {
 const arena=style==='arena',event=win?'win':bust?'bust':is180?'180':null;
 const path=event?pack.voiceEvents?.[event]:pack.scores?.[score];
 const text=arena?(win?'Game shot! '+player+' wins!':bust?'No score!':is180?'One hundred and eighty!':score+' points. '+remaining+' remaining.'):
  (win?player+', vittoria!':bust?'Fuori punteggio. Turno annullato.':is180?'Centottanta!':score+' punti. Restano '+remaining+'.');
 if(!playRecording(path,()=>speak(text,arena),true))speak(text,arena);
}
export function readAudioSettings(){
 try {const s=JSON.parse(localStorage.getItem('darts.audioSettings')||'{}');return {sound:s.sound!==false,voice:s.voice===true,style:s.style==='it'?'it':'arena'}}
 catch{return {sound:true,voice:false,style:'arena'}}
}
