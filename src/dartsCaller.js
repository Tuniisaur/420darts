import { unzipSync } from 'fflate';
import arthurKeys from './arthurKeys.json';

const DB='darts-caller-packs', STORE='packs', KEY='active';
const builtin={name:'Arthur · Inglese britannico',count:arthurKeys.length,builtin:true,
 urls:Object.fromEntries(arthurKeys.map(key=>[key,`${import.meta.env.BASE_URL}audio/caller/arthur/${key}.mp3`]))};
let current=builtin;
function database(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(DB,1);
  request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 });
}
async function storage(mode,operation){
 const db=await database();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,mode),request=operation(tx.objectStore(STORE));
  tx.oncomplete=()=>{db.close();resolve(request.result)};
  tx.onerror=()=>{db.close();reject(tx.error)};
  tx.onabort=()=>{db.close();reject(tx.error)};
 });
}
function setCurrent(pack){
 if(current&&!current.builtin)for(const url of Object.values(current.urls))URL.revokeObjectURL(url);
 current=pack?{name:pack.name,urls:Object.fromEntries(Object.entries(pack.files).map(([key,blob])=>[key,URL.createObjectURL(blob)]))}:builtin;
 return {name:current.name,count:Object.keys(current.urls).length,builtin:!!current.builtin};
}
export async function loadCallerPack(){
 try{return setCurrent(await storage('readonly',store=>store.get(KEY)))}
 catch{return setCurrent(null)}
}
function soundKey(filename){
 const name=filename.split(/[\\/]/).at(-1).toLowerCase();
 const match=name.match(/^(.+?)\.(mp3|wav)$/);
 if(!match)return null;
 const key=match[1].split('+')[0];
 return /^(\d{1,3}|gameshot|matchshot|busted|bull|bullseye|outside|gameon|d(?:[1-9]|1\d|20)|t(?:[1-9]|1\d|20)|s(?:[1-9]|1\d|20))$/.test(key)?key:null;
}
export async function importCallerPack(selection){
 const selected=[...selection],files={};
 const add=(name,bytes)=>{
  const key=soundKey(name);if(!key||files[key])return;
  const type=name.toLowerCase().endsWith('.mp3')?'audio/mpeg':'audio/wav';
  files[key]=new Blob([bytes],{type});
 };
 for(const file of selected){
  if(file.name.toLowerCase().endsWith('.zip')){
   const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>!!soundKey(entry.name)});
   for(const [name,bytes] of Object.entries(entries))add(name,bytes);
  }else if(soundKey(file.name))add(file.name,await file.arrayBuffer());
 }
 if(!Object.keys(files).some(key=>/^\d+$/.test(key)))throw new Error('Nessun file numerico riconosciuto. Servono file come 20.mp3 o 180.wav.');
 const name=selected.length===1?selected[0].name.replace(/\.zip$/i,''):'Darts Caller importato';
 await storage('readwrite',store=>store.put({name,files},KEY));
 return setCurrent({name,files});
}
export async function removeCallerPack(){
 await storage('readwrite',store=>store.delete(KEY));return setCurrent(null);
}
export function callerSound({score,zone,number,win,bust,is180},bySector){
 if(!current)return null;
 const keys=win?['gameshot']:bust?['busted']:is180?['180']:
  zone==='miss'?['outside','0']:zone==='bull'?['bullseye','50']:
  zone==='outerbull'?['bull','25']:
  bySector&&zone==='double'?['d'+number,'double'+number,String(score)]:
  bySector&&zone==='triple'?['t'+number,String(score)]:
  bySector&&zone==='single'?['s'+number,String(score),String(number)]:[String(score)];
 return keys.map(key=>current.urls[key]).find(Boolean)||null;
}
export function callerPreview(){return current?.urls['180']||current?.urls['60']||Object.values(current?.urls||{})[0]||null}
