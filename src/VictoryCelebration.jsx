import React,{useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {ArrowRight,Trophy,X} from 'lucide-react';
import './victory.css';

const colors=['#d4fc78','#f6d47c','#f4f4e9','#76c5a5'];
const confetti=Array.from({length:64},(_,i)=>({
 left:(i*37.7)%100,
 delay:(i%11)*0.075,
 duration:2.2+(i%7)*0.18,
 drift:((i*17)%150)-75,
 rotation:180+(i*79)%720,
 color:colors[i%colors.length]
}));

export default function VictoryCelebration({champion,name,subtitle,checkout,mode,onClose,onContinue}){
 const closeRef=useRef(null),continueRef=useRef(null);
 useEffect(()=>{
  const previous=document.activeElement;
  continueRef.current?.focus();
  function handle(event){
   if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();onClose();return}
   if(event.key==='Tab'){
    event.preventDefault();
    (document.activeElement===continueRef.current?closeRef:continueRef).current?.focus();
   }
  }
  window.addEventListener('keydown',handle,true);
  return()=>{window.removeEventListener('keydown',handle,true);if(previous instanceof HTMLElement&&previous.isConnected)previous.focus()};
 },[onClose]);
 return createPortal(<div className="victory-overlay">
  <div className="victory-confetti" aria-hidden="true">{confetti.map((p,i)=><i key={i} style={{'--left':p.left+'%','--delay':p.delay+'s','--duration':p.duration+'s','--drift':p.drift+'px','--rotation':p.rotation+'deg','--color':p.color}}/>)}</div>
  <section className={'victory-dialog '+(champion?'victory-champion':'')} role="dialog" aria-modal="true" aria-labelledby="victory-title">
   <button ref={closeRef} type="button" className="victory-close" onClick={onClose} aria-label="Chiudi animazione"><X size={20}/></button>
   <div className="victory-emblem" aria-hidden="true"><Trophy size={48} strokeWidth={1.6}/></div>
   <div className="victory-kicker">{champion?'CAMPIONE DEL TORNEO':'VITTORIA'}</div>
   <h2 id="victory-title">{name}</h2>
   {subtitle&&<p>{subtitle}</p>}
   <div className="victory-details"><span>{mode} · DOPPIO OUT</span>{checkout>0&&<span>CHECKOUT {checkout}</span>}</div>
   <button ref={continueRef} type="button" className="victory-continue" onClick={onContinue}>{champion?'Torna al torneo':'Continua'} <ArrowRight size={18}/></button>
  </section>
 </div>,document.body);
}
