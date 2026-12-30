import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ArrowRight, BarChart3, Camera, Crosshair, Play, RotateCcw, Settings, Sparkles, Undo2 } from 'lucide-react';
import { supabase } from './supabase.js';
import { NUMBERS, missResult, evaluateThrow, offBoardPoint } from './boardScoring.js';
import { loadCallerPack, importCallerPack, removeCallerPack } from './dartsCaller.js';
import { announceScore, announceCallerTurn, readAudioSettings, installAudioGestures, testVoice } from './matchExperience.js';
import TournamentPanel from './TournamentPanel.jsx';
import RoomsPanel from './RoomsPanel.jsx';
import { readRoomState, makeRoomStatePayload, roomStorageKey, upsertRoomSummary, isMissingRpcError } from './roomCollection.js';
import { getCheckoutSuggestions } from './checkout.js';
import { normalizePin, isValidPin, hashPin, verifyPin } from './pinGuard.js';
import VictoryCelebration from './VictoryCelebration.jsx';
import {createTournament,recordTournamentWinner,renameTournamentPlayer,updateTournament} from './tournament.js';
import {Trophy} from 'lucide-react';
import './style.css';
import './menu.css';
import { PlayerInsights, PlayerComparison } from './StatsInsights.jsx';
import LeaderboardPanel from './LeaderboardPanel.jsx';
import CameraReader from './CameraReader.jsx';

const BoardScene = React.lazy(() => import('./BoardScene.jsx'));
function createId(){return globalThis.crypto?.randomUUID?.()||`${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}-${Math.random().toString(36).slice(2,10)}`}
function MatchBoardScreen({entries,matchMode,teamMode,activePlayer,darts,lastTurn,total,liveScore,turn,won,turnBust,message,onHit,onUndo,onNext,onBack,tournamentLink,celebrationDismissed,onReplayCelebration,syncStatus,hasRoom,hasConflict,onRestore}){
 const [zoomTarget,setZoomTarget]=useState('');
 const [cameraOpen,setCameraOpen]=useState(false);
 const [replay,setReplay]=useState(null),[frame,setFrame]=useState(0);
 const replaySource=darts.length?{darts,player:activePlayer,turn}:lastTurn;
 const dartsLeft=Math.max(0,3-darts.length);
 const checkouts=useMemo(()=>won||turnBust||dartsLeft<1?[]:getCheckoutSuggestions(liveScore,dartsLeft),[won,turnBust,liveScore,dartsLeft]);
 useEffect(()=>{
  const previousOverflow=document.body.style.overflow;
  document.body.style.overflow='hidden';
  return()=>{document.body.style.overflow=previousOverflow};
 },[]);
 useEffect(()=>{
  if(!replay)return;
  const timer=setTimeout(()=>{
   if(frame>=replay.darts.length)setReplay(null);
   else setFrame(frame+1);
  },800);
  return()=>clearTimeout(timer);
 },[replay,frame]);
 const startReplay=()=>{
  if(replay){setReplay(null);return}
  if(replaySource?.darts.length){setZoomTarget('');setFrame(1);setReplay({...replaySource,darts:[...replaySource.darts]})}
 };
 const shown=replay?replay.darts.slice(0,frame):darts;
 const replayTotal=shown.reduce((sum,d)=>sum+d.score,0);
 const formatDartLabel=dart=>dart.zone==='miss'?'FUORI':dart.label.startsWith('TRIPLO')?`T${dart.number}`:dart.label.startsWith('DOPPIO')?`D${dart.number}`:dart.label==='BULL'?'BULL':dart.label;
 return <section className="match-shell" aria-label="Schermata partita">
  <header className="match-hud">
   <BackButton className="match-page-back" onClick={onBack} ariaLabel="Esci dalla partita"/>
   <div className="match-scoreboard" role="group" aria-label="Punteggi giocatori">
    {entries.map(entry=><div key={entry.id} className={'match-score-chip '+(entry.active?'is-active':'')} aria-current={entry.active?'true':undefined}>
     <div className="match-score-meta">
      <span className="match-score-name" title={entry.name}>{entry.name}</span>
      {entry.sublabel&&<small className="match-score-sub">{entry.sublabel}</small>}
     </div>
     <strong aria-live={entry.active?'polite':'off'}>{entry.score}</strong>
    </div>)}
   </div>
   <div className="match-turn-badge" aria-label={`Turno ${turn}, modalità ${matchMode}`}>
    <span>T<b>{turn}</b></span>
    <small>{teamMode?'2V2 · ':''}{matchMode}</small>
   </div>
  </header>
  <SyncStatus status={syncStatus} hasRoom={hasRoom} hasConflict={hasConflict} onRestore={onRestore}/>
  <div className="match-board-area">
   <React.Suspense fallback={<div className="canvas-loading">Caricamento bersaglio…</div>}><BoardScene darts={shown} onHit={replay?()=>{}:onHit} zoomTarget={zoomTarget} replay={!!replay}/></React.Suspense>
   <div className="match-info-strip"><div className="match-darts-row" aria-label="Lanci di questo turno"><div className="match-darts-chips">
    {[0,1,2].map(i=>{const dart=darts[i];return <div key={i} className={'match-dart-chip '+(dart?'is-filled':'')+(dart?.bust?' is-bust':'')}>{dart?<><b>{dart.score}</b><small>{formatDartLabel(dart)}</small></>:<span>—</span>}</div>})}
   </div><div className={'match-turn-summary '+(turnBust?'is-bust':won?'is-win':'')}>{turnBust?<b>BUST</b>:won?<><Sparkles size={13}/><b>CHIUSO</b></>:<><span>TURNO</span><b>{total}</b></>}</div></div></div>
   {replay&&<div className="canvas-tip replay-indicator" role="status">REPLAY · {replay.player} · {frame}/{replay.darts.length} · {replayTotal} PT {shown.at(-1)?.zone==='miss'?'· FUORI':''}</div>}
   {won&&celebrationDismissed&&<button type="button" className="board-view-button match-victory-replay" onClick={onReplayCelebration}>Rivedi celebrazione</button>}
  </div>
  <footer className="match-dock">
   {checkouts.length>0&&<div className="match-checkouts" role="status" aria-live="polite"><span className="match-checkouts-label">CHIUSURA CONSIGLIATA</span><div className="match-checkouts-routes">{checkouts.map((route,i)=><span key={route.join('-')} className={'match-checkout-pill '+(i===0?'is-best':'')}>{route.join(' · ')}</span>)}</div></div>}
   <div className="match-control-row"><div className="match-tools">
    <button type="button" className="board-view-button camera-open-button" onClick={()=>setCameraOpen(true)} disabled={!!replay||won||turnBust||darts.length>=3}><Camera size={15}/> Camera</button>
    <label><span>Zoom</span><select aria-label="Zoom mirato" value={zoomTarget} onChange={e=>setZoomTarget(e.target.value)}>
     <option value="">Intero bersaglio</option><option value="bull">Bull</option>
     {NUMBERS.map(n=><optgroup key={n} label={'Settore '+n}><option value={'D:'+n}>Doppio {n}</option><option value={'T:'+n}>Triplo {n}</option></optgroup>)}
    </select></label>
    <button type="button" className="board-view-button replay-button" disabled={!replaySource?.darts.length&&!replay} onClick={startReplay}>{replay?'Ferma replay':'▶ Replay turno'}</button>
   </div>
   <div className="match-actions">
    <button type="button" className="undo-btn" onClick={onUndo} disabled={!!replay||!darts.length||won}><Undo2 size={16}/> Annulla</button>
    <button type="button" className="next-btn" onClick={onNext} disabled={!!replay||(darts.length<3&&!won&&!turnBust)}>{won?'Vedi riepilogo':'Prossimo turno'} <ArrowRight size={16}/></button>
   </div></div>
  </footer>
  {cameraOpen&&<CameraReader onHit={onHit} remainingDarts={3-darts.length} onClose={()=>setCameraOpen(false)}/>}
 </section>;
}
function LiveScorebar({entries,turn,onBack}){
 return <aside className="live-scorebar" aria-label="Punteggio partita"><div className="live-scorebar-inner"><BackButton className="live-scorebar-back" onClick={onBack} ariaLabel="Torna alla home"/><div className="live-scorebar-entries">{entries.map(entry=><div key={entry.id} className={'live-score-entry '+(entry.active?'live-score-active':'')} aria-current={entry.active?'true':undefined}><span className="live-score-name" title={entry.name}>{entry.name}</span><strong aria-live={entry.active?'polite':'off'}>{entry.score}</strong></div>)}</div><span className="live-score-turn">TURNO <b>{turn}</b></span></div></aside>;
}
function drawBackgroundDart(ctx,x,y,angle,scale,opacity=1,wobble=0,showTrail=true){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle+wobble);ctx.scale(scale,scale);ctx.globalAlpha=opacity;
 if(showTrail){const trail=ctx.createLinearGradient(-92,0,-12,0);trail.addColorStop(0,'rgba(212,252,120,0)');trail.addColorStop(.72,'rgba(212,252,120,.08)');trail.addColorStop(1,'rgba(212,252,120,.22)');ctx.strokeStyle=trail;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-92,0);ctx.lineTo(-12,0);ctx.stroke()}
 ctx.shadowColor='rgba(0,0,0,.7)';ctx.shadowBlur=6;ctx.shadowOffsetY=3;
 ctx.fillStyle='#283027';ctx.strokeStyle='#c2df7a';ctx.lineWidth=.8;
 for(const side of [-1,1]){ctx.beginPath();ctx.moveTo(-35,side*1.5);ctx.lineTo(-59,side*10);ctx.lineTo(-54,side*2);ctx.lineTo(-39,side*.8);ctx.closePath();ctx.fill();ctx.stroke()}
 ctx.shadowBlur=0;ctx.shadowOffsetY=0;
 const shaft=ctx.createLinearGradient(0,-2,0,2);shaft.addColorStop(0,'#c7c4b8');shaft.addColorStop(.5,'#4e504a');shaft.addColorStop(1,'#e1ded1');ctx.strokeStyle=shaft;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-39,0);ctx.lineTo(-13,0);ctx.stroke();
 const barrel=ctx.createLinearGradient(0,-5,0,5);barrel.addColorStop(0,'#eee8d7');barrel.addColorStop(.22,'#87877d');barrel.addColorStop(.5,'#d8d3c4');barrel.addColorStop(.76,'#666860');barrel.addColorStop(1,'#242721');ctx.fillStyle=barrel;ctx.beginPath();ctx.moveTo(-14,-2.5);ctx.lineTo(-10,-4);ctx.lineTo(3,-3.3);ctx.lineTo(8,-2);ctx.lineTo(8,2);ctx.lineTo(3,3.3);ctx.lineTo(-10,4);ctx.lineTo(-14,2.5);ctx.closePath();ctx.fill();
 ctx.strokeStyle='#464841';ctx.lineWidth=.7;for(let ring=-10;ring<=3;ring+=2.2){ctx.beginPath();ctx.moveTo(ring,-3.4);ctx.lineTo(ring,3.4);ctx.stroke()}
 const nose=ctx.createLinearGradient(7,-2,13,2);nose.addColorStop(0,'#b3ad9c');nose.addColorStop(.5,'#f1e7cf');nose.addColorStop(1,'#4b4c46');ctx.fillStyle=nose;ctx.beginPath();ctx.moveTo(7,-2);ctx.lineTo(14,-1);ctx.lineTo(14,1);ctx.lineTo(7,2);ctx.closePath();ctx.fill();
 const point=ctx.createLinearGradient(13,-1,27,1);point.addColorStop(0,'#c8c6bc');point.addColorStop(.5,'#f1eee5');point.addColorStop(1,'#60615c');ctx.strokeStyle=point;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(13,0);ctx.lineTo(27,0);ctx.stroke();ctx.restore();
}
function GameBackdrop({motion=true}){
 const canvasRef=useRef(null);
 useEffect(()=>{const canvas=canvasRef.current,ctx=canvas.getContext('2d'),image=new Image();let frame=0,raf=0,start=performance.now(),w=0,h=0,dpr=1;
  image.src='/dartboard-reference.png';
  const resize=()=>{dpr=Math.min(window.devicePixelRatio||1,1.5);w=window.innerWidth;h=window.innerHeight;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);canvas.style.width=w+'px';canvas.style.height=h+'px';ctx.setTransform(dpr,0,0,dpr,0,0)};
  const render=now=>{frame++;ctx.clearRect(0,0,w,h);ctx.fillStyle='#080b0b';ctx.fillRect(0,0,w,h);
   if(image.complete&&image.naturalWidth){const t=motion?(now-start)/1000:0,zoom=motion?1+.018*Math.sin(t*.23):1,diameter=Math.min(h*.94,w*1.08)*zoom,cx=w*(w<650?.76:.72),cy=h*.52;ctx.save();ctx.globalAlpha=.83;ctx.filter=`blur(${Math.max(7,w*.007)}px) brightness(.42) saturate(.72)`;ctx.drawImage(image,cx-diameter/2,cy-diameter/2,diameter,diameter);ctx.restore();
    const phase=motion?((now-start)/1000)%5.8:0,flightStart=.72,flightDuration=1.62,impactAt=flightStart+flightDuration,targetX=cx+diameter*.13,targetY=cy-diameter*.11,sx=w*.96,sy=h*.88;
    if(motion&&phase>=flightStart&&phase<impactAt){
     const raw=(phase-flightStart)/flightDuration,travel=1-Math.pow(1-raw,2.4),arc=diameter*.045,px=sx+(targetX-sx)*travel,py=sy+(targetY-sy)*travel-Math.sin(Math.PI*raw)*arc,vx=targetX-sx,vy=targetY-sy-Math.PI*Math.cos(Math.PI*raw)*arc,angle=Math.atan2(vy,vx),scale=1.02-.24*travel;
     drawBackgroundDart(ctx,px,py,angle,scale,Math.min(1,raw*7),0);
    }
    if(motion&&phase>=impactAt&&phase<4.2){
     const impactElapsed=phase-impactAt,wobble=Math.sin(impactElapsed*34)*Math.exp(-impactElapsed*5)*.11,angle=Math.atan2(targetY-sy,targetX-sx),scale=.78;
     drawBackgroundDart(ctx,targetX,targetY,angle,scale,1,wobble,false);
     if(impactElapsed<.45){const progress=impactElapsed/.45,rad=12+progress*62,grad=ctx.createRadialGradient(targetX,targetY,1,targetX,targetY,rad);grad.addColorStop(0,`rgba(212,252,120,${.26*(1-progress)})`);grad.addColorStop(1,'rgba(212,252,120,0)');ctx.fillStyle=grad;ctx.beginPath();ctx.arc(targetX,targetY,rad,0,Math.PI*2);ctx.fill()}
    }
   }
   raf=requestAnimationFrame(render)
  };
  resize();window.addEventListener('resize',resize);raf=requestAnimationFrame(render);return()=>{cancelAnimationFrame(raf);window.removeEventListener('resize',resize)}
 },[motion]);
 return <canvas className="menu-video" ref={canvasRef} aria-hidden="true"/>;
}
function MenuButton({number,label,caption,icon,onClick,primary=false}){return <button className={'menu-button '+(primary?'menu-button-primary':'')} onClick={onClick}><span className="menu-button-number">{number}</span><span className="menu-button-icon">{icon}</span><span className="menu-button-copy"><b>{label}</b><small>{caption}</small></span><ArrowRight className="menu-button-arrow" size={18}/></button>}
function BackButton({onClick,ariaLabel='Torna alla schermata precedente',className=''}){return <button type="button" className={`page-back ${className}`.trim()} onClick={onClick} aria-label={ariaLabel}><span className="page-back-icon"><ArrowLeft size={16}/></span><span>INDIETRO</span></button>}
function HomeScreen({onStart,onStats,onSettings,onTournament,onRooms,roomName,motion,roomLoading,roomError,onRetry}){return <main className="game-menu home-menu"><GameBackdrop motion={motion}/><div className="menu-vignette"/><div className="menu-grain"/><section className="menu-content"><h1>420<br/><em>DARTS</em><span className="title-dot">.</span></h1><div className="menu-options"><MenuButton number="01" label="NUOVA PARTITA" caption="301 O 501 · DOPPIO OUT" icon={<Play size={17} fill="currentColor"/>} onClick={onStart} primary/><MenuButton number="02" label="STATISTICHE" caption="GIOCATORI E STORICO" icon={<BarChart3 size={17}/>} onClick={onStats}/><MenuButton number="03" label="TORNEO" caption="ELIMINAZIONE DIRETTA" icon={<Trophy size={17}/>} onClick={onTournament}/><MenuButton number="04" label="IMPOSTAZIONI" caption="GIOCATORI E PREFERENZE" icon={<Settings size={17}/>} onClick={onSettings}/><MenuButton number="05" label="STANZE" caption={roomName||"GESTISCI LE STANZE"} icon={<Crosshair size={17}/>} onClick={onRooms}/></div>{(roomLoading||roomError)&&<div className={'room-status '+(roomError?'room-status-error':'')} role="status"><span>{roomLoading?'SINCRONIZZAZIONE DELLA SALA…':roomError}</span>{roomError&&<button onClick={onRetry}>RIPROVA</button>}</div>}</section></main>}
function RoomGateScreen({motion,busy,error,onCreate,onJoin}){
 return <main className="game-menu home-menu room-gate-page"><GameBackdrop motion={motion}/><div className="menu-vignette"/><div className="menu-grain"/><section className="room-gate-shell"><header className="room-gate-head"><h1>GIOCA NELLA<br/><em>TUA STANZA</em><span className="title-dot">.</span></h1><p>Ogni stanza ha i propri giocatori, risultati e tornei. Entra con un codice invito oppure crea uno spazio per il tuo gruppo.</p></header><section className="room-gate-card"><div className="room-gate-card-head"><span>01 — SCEGLI COME INIZIARE</span><small>CODICE INVITO O NUOVA STANZA</small></div><RoomsPanel hideIntro rooms={[]} activeRoomId={null} activePlayersCount={0} activeStatsCount={0} multiRoomReady={true} busy={busy} onSelect={()=>{}} onCreate={onCreate} onJoin={onJoin} onRename={async()=>({ok:false})} onLeave={async()=>({ok:false})}/>{error&&<p className="room-error" role="alert">{error}</p>}</section></section></main>;
}
function SyncStatus({status,hasRoom,hasConflict,onRestore}){
 const labels={syncing:'Connessione alla stanza…',pending:'Modifiche in attesa di salvataggio',saving:'Salvataggio…',saved:'Salvato nella stanza',error:'Salvataggio non riuscito · nuovo tentativo automatico',conflict:'Conflitto: la stanza è cambiata su un altro dispositivo',local:'Dati salvati solo su questo dispositivo'};
 const current=hasRoom?status:'local';
 return <div className={`sync-status sync-status-${current}`} role={current==='error'||current==='conflict'?'alert':'status'} aria-live="polite"><span className="sync-status-dot" aria-hidden="true"/><span>{labels[current]||labels.syncing}</span>{hasConflict&&<button type="button" className="sync-restore-button" onClick={onRestore}>Ripristina le mie modifiche</button>}</div>;
}
function MenuSubpage({title,onBack,children,motion,wide=false,syncStatus,hasRoom,hasConflict,onRestore}){return <main className="game-menu"><GameBackdrop motion={motion}/><div className="menu-vignette"/><div className="menu-grain"/><div className="back-button-fixed floating-back"><BackButton onClick={onBack} ariaLabel="Torna alla home"/></div><section className={'submenu-content '+(wide?'submenu-content-wide':'')}><h1 className="submenu-title">{title}<span className="title-dot">.</span></h1>{syncStatus&&<SyncStatus status={syncStatus} hasRoom={hasRoom} hasConflict={hasConflict} onRestore={onRestore}/>}{children}</section></main>}
function AbortMatchDialog({onCancel,onConfirm}){return <div className="abort-dialog-backdrop" role="presentation"><section className="abort-dialog" role="alertdialog" aria-modal="true" aria-labelledby="abort-title" aria-describedby="abort-description"><div className="menu-eyebrow"><span/> PARTITA IN CORSO</div><h2 id="abort-title">Annullare la partita?</h2><p id="abort-description">I lanci e il punteggio di questa partita verranno scartati e non finiranno nello storico.</p><div className="abort-dialog-actions"><button className="abort-continue" onClick={onCancel}>CONTINUA PARTITA</button><button className="abort-confirm" onClick={onConfirm}>ANNULLA PARTITA</button></div></section></div>}
function PinConfirmDialog({title,description,confirmLabel='CONFERMA',busy=false,error='',onCancel,onConfirm}){
 const [pin,setPin]=useState('');
 return <div className="abort-dialog-backdrop" role="presentation"><section className="abort-dialog" role="alertdialog" aria-modal="true" aria-labelledby="pin-dialog-title" aria-describedby="pin-dialog-desc">
  <h2 id="pin-dialog-title">{title}</h2>
  <p id="pin-dialog-desc">{description}</p>
  <form onSubmit={e=>{e.preventDefault();onConfirm(pin)}}>
   <input className="pin-input" type="password" inputMode="numeric" autoComplete="off" maxLength={6} placeholder="PIN (4-6 cifre)" aria-label="Inserisci PIN" value={pin} onChange={e=>setPin(normalizePin(e.target.value))} autoFocus/>
   {error&&<p className="room-error" role="alert">{error}</p>}
   <div className="abort-dialog-actions">
    <button type="button" className="abort-continue" disabled={busy} onClick={onCancel}>ANNULLA</button>
    <button type="submit" className="abort-confirm" disabled={busy||!isValidPin(pin)}>{busy?'VERIFICA…':confirmLabel}</button>
   </div>
  </form>
 </section></div>;
}
function PinSettingsSection({hasPin,roomId,pinHash,onSavePinHash}){
 const [currentPin,setCurrentPin]=useState(''),[newPin,setNewPin]=useState(''),[confirmPin,setConfirmPin]=useState('');
 const [error,setError]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 async function savePin(event){
  event.preventDefault();setError('');setStatus('');
  if(!isValidPin(newPin)||newPin!==confirmPin){setError('Inserisci un PIN di 4-6 cifre identico nei due campi.');return}
  setBusy(true);
  try{
   if(hasPin&&!(await verifyPin(roomId,currentPin,pinHash))){setError('PIN attuale non corretto.');return}
   const nextHash=await hashPin(roomId,newPin);
   onSavePinHash(nextHash);
   setCurrentPin('');setNewPin('');setConfirmPin('');
   setStatus(hasPin?'PIN aggiornato per questa stanza.':'PIN attivato per questa stanza.');
  }catch(err){setError(err.message||'Impossibile salvare il PIN.')}
  finally{setBusy(false)}
 }
 async function removePin(){
  setError('');setStatus('');setBusy(true);
  try{
   if(!(await verifyPin(roomId,currentPin,pinHash))){setError('Inserisci il PIN attuale corretto per rimuoverlo.');return}
   onSavePinHash(null);setCurrentPin('');setNewPin('');setConfirmPin('');
   setStatus('Protezione PIN rimossa per questa stanza.');
  }catch(err){setError(err.message||'Operazione non riuscita.')}
  finally{setBusy(false)}
 }
 return <section className="pin-settings">
  <div className="setup-section-title">PROTEZIONE PIN <span>{hasPin?'ATTIVA':'NON ATTIVA'}</span></div>
  <p>{hasPin?'Il PIN è richiesto su tutti i dispositivi di questa stanza per eliminare giocatori, statistiche o storico.':'Imposta un PIN (4-6 cifre) per proteggere l’eliminazione di giocatori, statistiche e storico.'}</p>
  <form className="pin-form" onSubmit={savePin}>
   <div className="pin-fields">
    {hasPin&&<input type="password" inputMode="numeric" autoComplete="off" maxLength={6} placeholder="PIN attuale" aria-label="PIN attuale" value={currentPin} onChange={e=>{setCurrentPin(normalizePin(e.target.value));setError('')}}/>}
    <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} placeholder={hasPin?'Nuovo PIN':'PIN (4-6 cifre)'} aria-label="Nuovo PIN" value={newPin} onChange={e=>{setNewPin(normalizePin(e.target.value));setError('')}}/>
    <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} placeholder="Conferma PIN" aria-label="Conferma PIN" value={confirmPin} onChange={e=>{setConfirmPin(normalizePin(e.target.value));setError('')}}/>
   </div>
   <div className="pin-actions">
    <button type="submit" className="board-view-button" disabled={busy||!isValidPin(newPin)||!isValidPin(confirmPin)||(hasPin&&!isValidPin(currentPin))}>{hasPin?'Aggiorna PIN':'Attiva PIN'}</button>
    {hasPin&&<button type="button" className="room-icon-btn" disabled={busy||!isValidPin(currentPin)} onClick={removePin}>Rimuovi PIN</button>}
   </div>
   {status&&<p className="pin-status" role="status">{status}</p>}
   {error&&<p className="room-error" role="alert">{error}</p>}
  </form>
 </section>;
}
function readPlayers(){try{const value=JSON.parse(localStorage.getItem('darts.players')||'["Giocatore 1"]');return Array.isArray(value)?value.filter(v=>typeof v==='string'&&v.trim()):['Giocatore 1']}catch{return ['Giocatore 1']}}
function readStats(){try{return JSON.parse(localStorage.getItem('darts.playerStats')||'{}')}catch{return {}}}
function readMatchHistory(){try{const history=JSON.parse(localStorage.getItem('darts.matchHistory')||'[]');return Array.isArray(history)?history:[]}catch{return []}}
function getPlayerRoundScores(dartLog,player){const rounds=new Map();for(const dart of dartLog||[])if(dart.player===player){const key=dart.round??'legacy';rounds.set(key,[...(rounds.get(key)||[]),dart])}return [...rounds.values()].map(darts=>darts.some(dart=>dart.bust)?0:darts.reduce((sum,dart)=>sum+dart.score,0))}
function CheckoutSuggestions({remaining,dartsLeft}){const suggestions=useMemo(()=>getCheckoutSuggestions(remaining,dartsLeft),[remaining,dartsLeft]);if(remaining>170||remaining<2||dartsLeft<1)return null;return <section className="checkout-hints"><div className="checkout-hints-head"><span>CHIUSURE POSSIBILI</span><small>{dartsLeft} {dartsLeft===1?'FRECCETTA':'FRECCETTE'} RIMASTE</small></div>{suggestions.length?<div className="checkout-routes">{suggestions.map((route,i)=><div className={'checkout-route '+(i===0?'checkout-route-best':'')} key={route.join('-')}><span>{i===0?'CONSIGLIATA':'ALTERNATIVA'}</span><b>{route.join('  ·  ')}</b></div>)}</div>:<p className="no-checkout">Nessuna chiusura disponibile in {dartsLeft} {dartsLeft===1?'freccetta':'freccette'}.</p>}</section>}
function SetupScreen({players,selectedPlayers,onToggle,onStart,onBack,onGoSettings,roomName,motion}){const [mode,setMode]=useState(301),[teamMode,setTeamMode]=useState(false),canStart=teamMode?selectedPlayers.length===4:selectedPlayers.length===2;return <MenuSubpage title="NUOVA PARTITA" kicker={roomName?`SCEGLI LE REGOLE · ${roomName.toUpperCase()}`:"SCEGLI LE REGOLE"} motion={motion} onBack={onBack}><div className="game-type-picker"><button className={!teamMode?'game-type-selected':''} onClick={()=>setTeamMode(false)}>1 VS 1</button><button className={teamMode?'game-type-selected':''} onClick={()=>setTeamMode(true)}>SQUADRE 2 VS 2</button></div><div className="mode-grid">{[301,501].map(value=><button key={value} className={'mode-card '+(mode===value?'mode-selected':'')} onClick={()=>setMode(value)}><span>{teamMode?'02 — SFIDA A SQUADRE':'01 — SFIDA 1 VS 1'}</span><strong>{value}</strong><small>DOPPIO OUT</small></button>)}</div><div className="setup-players"><div className="setup-section-title">GIOCATORI <span>{selectedPlayers.length} / {teamMode?4:2} SELEZIONATI</span></div><p className="team-setup-hint">{teamMode?'Scegli 4 giocatori: i primi due formeranno la Squadra 1, gli altri due la Squadra 2.':'Scegli 2 giocatori per la sfida uno contro uno.'}</p>{players.length?<div className="player-picker">{players.map(name=>{const selectedIndex=selectedPlayers.indexOf(name);return <button key={name} className={'player-chip '+(selectedIndex>=0?'player-chip-selected':'')} onClick={()=>onToggle(name,teamMode?4:2)}><span className="player-initial">{name.trim().charAt(0).toUpperCase()}</span><span>{name}</span><span className="player-check">{selectedIndex>=0?teamMode?selectedIndex<2?'S1':'S2':'✓':'+'}</span></button>})}</div>:<div className="setup-empty-room"><span>Nessun giocatore in questa stanza. Aggiungi i giocatori per iniziare.</span>{onGoSettings&&<button type="button" className="board-view-button" onClick={onGoSettings}>Aggiungi giocatori</button>}</div>}</div><button className="start-match" disabled={!canStart} onClick={()=>onStart(mode,selectedPlayers,teamMode)}><Play size={17} fill="currentColor"/> {teamMode?'INIZIA SFIDA 2 VS 2':'INIZIA SFIDA 1 VS 1'} · {mode} <ArrowRight size={17}/></button></MenuSubpage>}
function PlayerSettings({players,onAdd,onRemove,onRename,notice}){
 const [name,setName]=useState(''),[editingPlayer,setEditingPlayer]=useState(''),[renameDraft,setRenameDraft]=useState('');
 const startRename=player=>{setEditingPlayer(player);setRenameDraft(player)};
 const cancelRename=()=>{setEditingPlayer('');setRenameDraft('')};
 const saveRename=(event,player)=>{event.preventDefault();const next=renameDraft.trim();if(next&&onRename(player,next)!==false)cancelRename()};
 return <div className="player-settings">
  <form className="add-player-form" onSubmit={e=>{e.preventDefault();if(onAdd(name))setName('')}}><input aria-label="Nome giocatore" placeholder="Nome del giocatore" value={name} maxLength={24} onChange={e=>setName(e.target.value)}/><button type="submit" disabled={!name.trim()}>AGGIUNGI <span>+</span></button></form>
  {notice&&<p className="room-error" role="status">{notice}</p>}
  <div className="setup-section-title">GIOCATORI REGISTRATI <span>{players.length}</span></div>
  {players.length?<div className="settings-player-list">{players.map(player=><div className="settings-player" key={player}>
   <span className="player-initial">{player.trim().charAt(0).toUpperCase()}</span>
   {editingPlayer===player?<form className="settings-player-rename" onSubmit={event=>saveRename(event,player)}><input autoFocus aria-label={'Nuovo nome per '+player} value={renameDraft} maxLength={24} onChange={event=>setRenameDraft(event.target.value)} onKeyDown={event=>{if(event.key==='Escape')cancelRename()}}/><button type="submit" disabled={!renameDraft.trim()||renameDraft.trim()===player}>SALVA</button><button type="button" className="settings-player-cancel" onClick={cancelRename}>ANNULLA</button></form>:<><strong className="settings-player-name">{player}</strong><div className="settings-player-actions"><button type="button" className="settings-player-rename-btn" onClick={()=>startRename(player)}>RINOMINA</button><button type="button" className="settings-player-remove-btn" aria-label={'Rimuovi '+player} onClick={()=>onRemove(player)}>RIMUOVI</button></div></>}
  </div>)}</div>:<p className="empty-players">Aggiungi almeno un giocatore per iniziare una partita.</p>}
 </div>;
}
function PlayerStatCard({name,stats,onClick}){const average=stats.darts?((stats.scored/stats.darts)*3).toFixed(1):'—';return <button className="stats-player-card" onClick={onClick}><div className="stats-player-heading"><span className="player-initial">{name.trim().charAt(0).toUpperCase()}</span><strong>{name}</strong><span className="player-detail-link">VEDI DETTAGLI <ArrowRight size={13}/></span></div><div className="stats-values"><div><b>{stats.games}</b><span>PARTITE</span></div><div><b>{stats.wins}</b><span>VITTORIE</span></div><div><b>{average}</b><span>MEDIA / 3 DARDI</span></div><div><b>{stats.bestCheckout||'—'}</b><span>MIGLIOR CHECKOUT</span></div></div></button>}
function MatchHistoryCard({match,onClick,player}){const result=match.results?.[player],isWinner=player&&(match.winners?.includes(player)||match.winner===player);return <button type="button" className="history-card history-card-button" onClick={onClick}><div className="history-main"><div className="history-result"><strong>{player?(isWinner?'VITTORIA':'PARTITA'):(match.winnerTeam||match.winner)}</strong><span>{player&&result?`${result.points} PUNTI · ${result.darts} LANCI`:player?'APRI DETTAGLI':match.winnerTeam?'SQUADRA VINCITRICE':'VINCITORE'}</span></div><div className="history-meta"><b>{match.teamMode?'SQUADRE · ':''}{match.mode} · DOPPIO OUT</b><span>{new Date(match.date).toLocaleString('it-IT',{dateStyle:'medium',timeStyle:'short'})}</span></div><div className="history-checkout"><b>{player&&!isWinner?'—':match.checkout}</b><span>CHECKOUT</span></div></div><div className="history-players">GIOCATORI: {(match.players||[]).join(' · ')} <i/> {match.throws} LANCI <ArrowRight size={14}/></div></button>}
function MatchHistoryArchive({history,tournaments,onOpenMatch}){
 const [query,setQuery]=useState(''),[player,setPlayer]=useState(''),[mode,setMode]=useState(''),[tournamentId,setTournamentId]=useState(''),[fromDate,setFromDate]=useState(''),[toDate,setToDate]=useState('');
 const playerOptions=useMemo(()=>[...new Set(history.flatMap(match=>match.players||[]))].sort((a,b)=>a.localeCompare(b,'it')),[history]);
 const tournamentNames=new Map(tournaments.map(item=>[item.id,item.name]));
 const tournamentOptions=useMemo(()=>[...new Set(history.map(match=>match.tournamentLink?.tournamentId).filter(Boolean))].map(id=>({id,name:tournamentNames.get(id)||'Torneo archiviato'})).sort((a,b)=>a.name.localeCompare(b.name,'it')),[history,tournaments]);
 const filtered=useMemo(()=>{
  const term=query.trim().toLocaleLowerCase('it').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  return history.filter(match=>{
   const parsedDate=new Date(match.date);
   const date=Number.isNaN(parsedDate.getTime())?'':[parsedDate.getFullYear(),String(parsedDate.getMonth()+1).padStart(2,'0'),String(parsedDate.getDate()).padStart(2,'0')].join('-');
   const haystack=[...(match.players||[]),match.winner,match.winnerTeam,tournamentNames.get(match.tournamentLink?.tournamentId)].filter(Boolean).join(' ').toLocaleLowerCase('it').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
   return (!term||haystack.includes(term))&&(!player||(match.players||[]).includes(player))&&(!mode||String(match.mode)===mode)&&(!tournamentId||(match.tournamentLink?.tournamentId||'')===tournamentId)&&(!fromDate||date>=fromDate)&&(!toDate||date<=toDate);
  });
 },[history,query,player,mode,tournamentId,fromDate,toDate,tournaments]);
 const reset=()=>{setQuery('');setPlayer('');setMode('');setTournamentId('');setFromDate('');setToDate('')};
 const hasFilters=!!(query||player||mode||tournamentId||fromDate||toDate);
 return <>
  <div className="history-filter-panel" role="search" aria-label="Filtra lo storico partite">
   <label className="history-search-field">Cerca<input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Giocatore, vincitore o torneo"/></label>
   <label>Giocatore<select value={player} onChange={event=>setPlayer(event.target.value)}><option value="">Tutti</option>{playerOptions.map(name=><option key={name} value={name}>{name}</option>)}</select></label>
   <label>Modalità<select value={mode} onChange={event=>setMode(event.target.value)}><option value="">Tutte</option><option value="301">301</option><option value="501">501</option></select></label>
   <label>Torneo<select value={tournamentId} onChange={event=>setTournamentId(event.target.value)}><option value="">Tutti</option>{tournamentOptions.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
   <label>Dal<input type="date" value={fromDate} max={toDate||undefined} onChange={event=>setFromDate(event.target.value)}/></label>
   <label>Al<input type="date" value={toDate} min={fromDate||undefined} onChange={event=>setToDate(event.target.value)}/></label>
   {hasFilters&&<button type="button" className="history-filter-reset" onClick={reset}>Azzera filtri</button>}
  </div>
  <div className="history-filter-summary" role="status">{filtered.length} {filtered.length===1?'partita trovata':'partite trovate'} su {history.length}</div>
  {filtered.length?<div className="stats-history-list">{filtered.map(match=><MatchHistoryCard key={match.id} match={match} onClick={()=>onOpenMatch(match)}/>)}</div>:<p className="history-empty stats-empty-history">{hasFilters?'Nessuna partita corrisponde ai filtri selezionati.':'Le partite completate appariranno qui.'}</p>}
 </>;
}
function MatchDetail({match,onBack,onRematch,motion}){
 const details=(match.players||[]).map(player=>{const darts=(match.dartLog||[]).filter(d=>d.player===player),rounds=getPlayerRoundScores(match.dartLog,player),points=rounds.reduce((sum,value)=>sum+value,0);return {player,darts,rounds,points,team:match.teams?.find(team=>team.players.includes(player))?.name,average:darts.length?(points/darts.length*3).toFixed(1):'—',best:rounds.length?Math.max(...rounds):0,hundreds:rounds.filter(v=>v>=100).length,oneForties:rounds.filter(v=>v>=140).length,oneEighties:rounds.filter(v=>v===180).length,misses:darts.filter(d=>d.zone==='miss').length}});
 const hasLog=!!match.dartLog?.length;
 return <MenuSubpage title="RIEPILOGO MATCH" kicker="STATISTICHE PARTITA" motion={motion} onBack={onBack}><div className="match-detail-hero"><div><span>{match.teamMode?'SQUADRE · ':''}{match.mode} · DOPPIO OUT</span><strong>{match.winnerTeam||match.winner}</strong><small>VINCITORI · CHIUSURA {match.checkout}</small></div><time>{new Date(match.date).toLocaleString('it-IT',{dateStyle:'full',timeStyle:'short'})}</time></div><div className="setup-section-title match-detail-heading">CONFRONTO GIOCATORI <span>{match.players?.length||0}</span></div>{hasLog?<div className="match-player-stats">{details.map(stat=><article className="match-player-card" key={stat.player}><div className="match-player-title"><span className="player-initial">{stat.player.trim().charAt(0).toUpperCase()}</span><strong>{stat.player}</strong>{stat.team&&<span className="team-mini">{stat.team}</span>}{(match.winners?.includes(stat.player)||match.winner===stat.player)&&<span className="winner-tag">VINCITORE</span>}</div><div className="match-metrics"><div><b>{stat.points}</b><span>PUNTI</span></div><div><b>{stat.average}</b><span>MEDIA / 3</span></div><div><b>{stat.darts.length}</b><span>FRECCETTE</span></div><div><b>{stat.best||'—'}</b><span>BEST TURNO</span></div><div><b>{stat.hundreds}</b><span>100+</span></div><div><b>{stat.oneForties}</b><span>140+</span></div><div><b>{stat.oneEighties}</b><span>180</span></div><div><b>{stat.misses}</b><span>FUORI</span></div></div><div className="match-rounds"><span>TURNI</span>{stat.rounds.map((score,i)=><b className={score>=100?'round-highlight':''} key={i}>{score}</b>)}</div></article>)}</div>:<div className="legacy-match-note">Per questa partita è disponibile il riepilogo del risultato. Il dettaglio dei singoli lanci sarà salvato nelle prossime partite.</div>}<div className="match-detail-actions"><button type="button" className="match-rematch-button" onClick={onRematch}><RotateCcw size={15}/> RIVINCITA</button></div></MenuSubpage>
}function PlayerAdvancedStats({name,stats,history,tournaments=[],onBack,onMatchClick,motion}){
 const games=history.filter(m=>m.players?.includes(name));
 const tournamentTitles=tournaments.filter(tournament=>{const finalMatch=tournament.rounds?.at(-1)?.[0];return finalMatch?.done&&finalMatch.winner===name});
 const rounds=games.flatMap(m=>getPlayerRoundScores(m.dartLog,name));
 const bestLeg=games.filter(m=>(m.winners?.includes(name)||m.winner===name)&&m.results?.[name]?.darts).reduce((best,m)=>Math.min(best,m.results[name].darts),Infinity);
 let streak=0,bestStreak=0;for(const m of [...games].reverse()){if(m.winners?.includes(name)||m.winner===name){streak++;bestStreak=Math.max(bestStreak,streak)}else streak=0}
 const average=stats.darts?(stats.scored/stats.darts*3).toFixed(1):'—';
 const metrics=[['PARTITE',stats.games],['VITTORIE',stats.wins],['TORNEI VINTI',tournamentTitles.length],['PERCENTUALE VITTORIE',stats.games?Math.round(stats.wins/stats.games*100)+'%':'—'],['MEDIA / 3 FRECCETTE',average],['FRECCETTE LANCIATE',stats.darts],['PUNTI TOTALI',stats.scored],['MIGLIOR CHECKOUT',stats.bestCheckout||'—'],['LEG PIÙ VELOCE',Number.isFinite(bestLeg)?bestLeg+' DARDI':'—']];
 return <MenuSubpage title={name.toUpperCase()} kicker="STATISTICHE AVANZATE" motion={motion} onBack={onBack}>
 <div className="advanced-stats-grid">{metrics.map(([label,value])=><article key={label}><span>{label}</span><b>{value}</b></article>)}</div>
 <section className="advanced-panel tournament-palmares"><div className="setup-section-title">PALMARÈS TORNEI <span>{tournamentTitles.length} {tournamentTitles.length===1?'TITOLO':'TITOLI'}</span></div>{tournamentTitles.length?<div className="tournament-palmares-list">{tournamentTitles.map(tournament=><article key={tournament.id}><Trophy size={17}/><div><b>{tournament.name}</b><span>{tournament.mode} · DOPPIO OUT</span></div></article>)}</div>:<p className="history-empty">Nessun torneo vinto finora.</p>}</section>
 <PlayerInsights history={history} name={name}/>
 <section className="advanced-panel insight-panel"><div className="setup-section-title">PUNTEGGI ALTI <span>PER TURNO</span></div><div className="milestone-grid">{[['100+',rounds.filter(s=>s>=100).length],['140+',rounds.filter(s=>s>=140).length],['180',rounds.filter(s=>s===180).length]].map(([label,value])=><div key={label}><b>{value}</b><span>{label}</span></div>)}</div><div className="advanced-inline"><span>Miglior striscia di vittorie</span><b>{bestStreak}</b></div></section>
 <section className="player-recent"><div className="setup-section-title">PARTITE RECENTI <span>{Math.min(10,games.length)}</span></div>{games.length?<div className="history-list">{games.slice(0,10).map(match=><MatchHistoryCard key={match.id} match={match} player={name} onClick={()=>onMatchClick(match)}/>)}</div>:<p className="history-empty">Le partite completate da {name} appariranno qui.</p>}</section>
 </MenuSubpage>;
}
function App(){
 const [screen,setScreen]=useState('home');
 const [tournaments,setTournaments]=useState(()=>{try{const t=JSON.parse(localStorage.getItem('darts.tournaments')||'[]');return Array.isArray(t)?t:[]}catch{return []}});
 const [tournamentLink,setTournamentLink]=useState(null),[focusedTournament,setFocusedTournament]=useState(null);
 const [players,setPlayers]=useState(readPlayers);
 const [playerStats,setPlayerStats]=useState(readStats);
 const [matchHistory,setMatchHistory]=useState(readMatchHistory);
 const [selectedPlayer,setSelectedPlayer]=useState('');
 const [selectedMatch,setSelectedMatch]=useState(null);
 const [statsTab,setStatsTab]=useState('players');
 const [matchDetailReturn,setMatchDetailReturn]=useState('stats');
 const [roomId,setRoomId]=useState(null);
 const [rooms,setRooms]=useState([]);
 const [multiRoomReady,setMultiRoomReady]=useState(false);
 const [roomBusy,setRoomBusy]=useState(false);
 const [roomLoading,setRoomLoading]=useState(true);
 const [roomError,setRoomError]=useState('');
 const [syncStatus,setSyncStatus]=useState('syncing');
 const [cloudReady,setCloudReady]=useState(false);
 const skipCloudWrite=useRef(false);
 const saveTimerRef=useRef(null);
 const retryTimerRef=useRef(null);
 const latestSaveRef=useRef(null);
 const dirtySaveRef=useRef(false);
 const [conflictBackup,setConflictBackup]=useState(null);
 const [playerNotice,setPlayerNotice]=useState('');
 const [pinHash,setPinHash]=useState(null);
 const [pendingRemovePlayer,setPendingRemovePlayer]=useState(null);
 const [pinDialogError,setPinDialogError]=useState('');
 const [resetPinInput,setResetPinInput]=useState('');
 const roomRevision=useRef(0);
 const activeRoom=rooms.find(r=>r.id===roomId)||null;
 const activeRoomName=activeRoom?.room_name||'';
 const isRoomCreator=activeRoom?.is_creator!==false;
 const [selectedPlayers,setSelectedPlayers]=useState(()=>readPlayers());
 const [motion,setMotion]=useState(true);
 const [audioSettings,setAudioSettings]=useState(readAudioSettings);
 const [audioStatus,setAudioStatus]=useState('');
 const [callerInfo,setCallerInfo]=useState(null),[callerBusy,setCallerBusy]=useState(false);
 useEffect(()=>{let mounted=true;loadCallerPack().then(info=>{if(mounted)setCallerInfo(info)}).catch(()=>{});return()=>{mounted=false}},[]);
 async function importCallerFiles(files){
  if(!files?.length)return;
  setCallerBusy(true);setAudioStatus('Importazione in corso…');
  try{const info=await importCallerPack(files);setCallerInfo(info);setAudioSettings(s=>({...s,style:'caller',voice:true}));setAudioStatus('Pacchetto importato. Premi Prova voce.')}
  catch(error){setAudioStatus(error.message||'Importazione non riuscita.')}
  finally{setCallerBusy(false)}
 }
 async function deleteCallerPack(){
  setCallerBusy(true);
  try{const info=await removeCallerPack();setCallerInfo(info);setAudioSettings(s=>({...s,style:'caller',bySector:false}));setAudioStatus('Voce Arthur ripristinata.')}
  catch{setAudioStatus('Rimozione non riuscita.')}
  finally{setCallerBusy(false)}
 }
 useEffect(()=>installAudioGestures(),[]);
 useEffect(()=>{try{localStorage.setItem('darts.audioSettings',JSON.stringify(audioSettings))}catch{}},[audioSettings]);
 const [matchMode,setMatchMode]=useState(301);
 const [teamMode,setTeamMode]=useState(false);
 const [matchTeams,setMatchTeams]=useState([]);
 const [matchPlayers,setMatchPlayers]=useState([]);
 const [playerScores,setPlayerScores]=useState({});
 const [activeIndex,setActiveIndex]=useState(0);
 const [turn,setTurn]=useState(1);
 const [darts,setDarts]=useState([]);
 const [lastTurn,setLastTurn]=useState(null);
 const [matchThrows,setMatchThrows]=useState([]);
 const [message,setMessage]=useState('Tocca il bersaglio per segnare il primo lancio.');
 const [won,setWon]=useState(false);
 const [celebrationDismissed,setCelebrationDismissed]=useState(false);
 const closeCelebration=useCallback(()=>setCelebrationDismissed(true),[]);
 useEffect(()=>{if(!won)setCelebrationDismissed(false)},[won]);
 const [showAbortConfirm,setShowAbortConfirm]=useState(false);
 const [showResetConfirm,setShowResetConfirm]=useState(false);
 const [resetBusy,setResetBusy]=useState(false),[resetMessage,setResetMessage]=useState('');
 const resetInProgress=useRef(false);
 const total=darts.reduce((sum,dart)=>sum+dart.score,0);
 const activePlayer=matchPlayers[activeIndex]||players[0]||'Giocatore 1';
 const activeTeamIndex=activeIndex%2;
 const activeTeam=teamMode?matchTeams[activeTeamIndex]:null;
 const score=playerScores[teamMode?`team-${activeTeamIndex}`:activePlayer]??matchMode;
 const turnBust=darts.some(dart=>dart.bust)||(darts.length>0&&(score-total<0||score-total===1||(score-total===0&&!['double','bull'].includes(darts.at(-1).zone))));

 async function ensureAnonymousSession(){if(!supabase)throw new Error('Configurazione Supabase mancante.');const {data:{session}}=await supabase.auth.getSession();if(session)return;const {error}=await supabase.auth.signInAnonymously();if(error)throw error}

 const cancelPendingSave=useCallback(()=>{
  if(saveTimerRef.current){clearTimeout(saveTimerRef.current);saveTimerRef.current=null}
  if(retryTimerRef.current){clearTimeout(retryTimerRef.current);retryTimerRef.current=null}
 },[]);
 const applyRoomSnapshot=useCallback(state=>{
  setPlayers(state.players||[]);setSelectedPlayers(state.selectedPlayers||[]);
  setPlayerStats(state.stats||{});setMatchHistory(state.history||[]);setTournaments(state.tournaments||[]);
  setMotion(state.motion??true);setPinHash(state.pinHash||null);setSelectedPlayer('');setSelectedMatch(null);setFocusedTournament(null);
  const active=state.activeMatch;
  setTournamentLink(active?.tournamentLink||null);
  setMatchMode(active?.mode||301);setTeamMode(!!active?.teamMode);setMatchTeams(active?.teams||[]);
  setMatchPlayers(active?.players||[]);setPlayerScores(active?.scores||{});setActiveIndex(active?.activeIndex||0);
  setTurn(active?.turn||1);setDarts(active?.darts||[]);setMatchThrows(active?.throws||[]);
  setMessage(active?.message||'Tocca il bersaglio per segnare il primo lancio.');setWon(!!active?.won);setLastTurn(null);
 },[]);
 const acceptCloudRow=useCallback(row=>{
  const state=readRoomState(row);
  applyRoomSnapshot(state);
  return state;
 },[applyRoomSnapshot]);
 const openSharedRoom=useCallback(async(id,{seed=null,keepScreen=false}={})=>{
  if(!supabase)throw new Error('Configurazione Supabase mancante.');
  cancelPendingSave();
  setRoomLoading(true);setSyncStatus('syncing');setRoomError('');await ensureAnonymousSession();
  let row;
  if(seed){const {data,error}=await supabase.from('darts_room_state').upsert({room_id:id,...seed,updated_at:new Date().toISOString()},{onConflict:'room_id'}).select().single();if(error)throw error;row=data}
  else{const {data,error}=await supabase.from('darts_room_state').select('*').eq('room_id',id).single();if(error)throw error;row=data}
  roomRevision.current=Number(row.revision||0);skipCloudWrite.current=true;
  const state=acceptCloudRow(row);
  try{localStorage.setItem('darts.roomId',id)}catch{}
  setRoomId(id);setCloudReady(true);setRoomLoading(false);setSyncStatus('saved');
  if(!keepScreen)setScreen(state.activeMatch?'game':'home');
 },[acceptCloudRow,cancelPendingSave]);
 const fetchMyRooms=useCallback(async()=>{
  const {data,error}=await supabase.rpc('list_my_darts_rooms');
  if(error)throw error;
  return Array.isArray(data)?data:[];
 },[]);
 async function autoJoinSharedRoom(){
  try{
   setRoomLoading(true);setRoomError('');await ensureAnonymousSession();
   let list=null;
   try{
    list=await fetchMyRooms();
    setMultiRoomReady(true);
   }catch(err){
    if(isMissingRpcError(err))setMultiRoomReady(false);
    else throw err;
   }
   if(list){
    setRooms(list);
    if(!list.length){
     // Privacy: never auto-join an existing group's room on a brand-new device.
     setCloudReady(false);setRoomId(null);setRoomLoading(false);setScreen('gate');
     return;
    }
    let savedId='';try{savedId=localStorage.getItem('darts.roomId')||''}catch{}
    const target=list.find(r=>r.id===savedId)||list[0];
    if(target)await openSharedRoom(target.id);
    return;
   }
   // Fallback before SQL migration is applied.
   const {data,error}=await supabase.rpc('join_shared_darts_room');if(error)throw error;
   const seed=data.is_new?{players,player_stats:playerStats,match_history:matchHistory,preferences:{tournaments,motion}}:null;
   await openSharedRoom(data.room_id,{seed});
   setRooms([{id:data.room_id,room_name:'Sala principale',invite_code:'',players_count:players.length,matches_count:matchHistory.length}]);
  }catch(error){setRoomError(error.message||'Connessione Supabase non riuscita.');setRoomLoading(false)}
 }
 useEffect(()=>{autoJoinSharedRoom()},[]);
 useEffect(()=>{
  if(!roomId||!cloudReady||!supabase)return;
  const channel=supabase.channel('darts-room-'+roomId).on('postgres_changes',{event:'UPDATE',schema:'public',table:'darts_room_state',filter:'room_id=eq.'+roomId},payload=>{
   const row=payload.new;if(!row||Number(row.revision||0)<=roomRevision.current)return;
   roomRevision.current=Number(row.revision||0);skipCloudWrite.current=true;acceptCloudRow(row);
  }).subscribe();
  return()=>{supabase.removeChannel(channel)};
 },[roomId,cloudReady,acceptCloudRow]);
 const activeMatch=useMemo(()=>matchPlayers.length?{tournamentLink,mode:matchMode,teamMode,teams:matchTeams,players:matchPlayers,scores:playerScores,activeIndex,turn,darts,throws:matchThrows,message,won}:null,[matchPlayers,matchMode,teamMode,matchTeams,playerScores,activeIndex,turn,darts,matchThrows,message,won,tournamentLink]);
 const snapshot=useMemo(()=>({players,stats:playerStats,history:matchHistory,tournaments,selectedPlayers,activeMatch,pinHash}),[players,playerStats,matchHistory,tournaments,selectedPlayers,activeMatch,pinHash]);
 const roomPayload=useMemo(()=>cloudReady?makeRoomStatePayload(snapshot,motion):null,[cloudReady,snapshot,motion]);
 useEffect(()=>{
  if(!roomId||!roomPayload)return;
  try{
   localStorage.setItem(roomStorageKey(roomId,'players'),JSON.stringify(roomPayload.players));
   localStorage.setItem(roomStorageKey(roomId,'playerStats'),JSON.stringify(roomPayload.player_stats));
   localStorage.setItem(roomStorageKey(roomId,'matchHistory'),JSON.stringify(roomPayload.match_history));
  }catch{}
 },[roomId,roomPayload]);
 useEffect(()=>{
  if(!roomId)return;
  setRooms(prev=>prev.map(r=>r.id===roomId?{...r,players_count:players.length,matches_count:matchHistory.length}:r));
 },[roomId,players.length,matchHistory.length]);
 const persistCloudPayload=useCallback(async(targetRoomId,payload)=>{
  if(!targetRoomId||!payload||!supabase||resetInProgress.current)return false;
  setSyncStatus('saving');
  dirtySaveRef.current=false;
  const {data,error}=await supabase.rpc('save_darts_room_state',{p_room_id:targetRoomId,p_expected_revision:roomRevision.current,p_state:payload});
  if(error){
   dirtySaveRef.current=true;
   setSyncStatus('error');
   setRoomError('Salvataggio non riuscito: '+error.message+' (nuovo tentativo tra poco)');
   if(!retryTimerRef.current){
    retryTimerRef.current=setTimeout(()=>{retryTimerRef.current=null;if(dirtySaveRef.current&&latestSaveRef.current)persistCloudPayload(latestSaveRef.current.roomId,latestSaveRef.current.payload)},3000);
   }
   return false;
  }
  if(data.saved){
   roomRevision.current=Math.max(roomRevision.current,Number(data.row.revision));
   setConflictBackup(null);setRoomError('');setSyncStatus(dirtySaveRef.current?'pending':'saved');
   return true;
  }
  setConflictBackup({roomId:targetRoomId,payload});
  setSyncStatus('conflict');
  roomRevision.current=Number(data.row.revision||0);skipCloudWrite.current=true;acceptCloudRow(data.row);
  setRoomError('La stanza è stata aggiornata da un altro dispositivo. Puoi ripristinare le tue modifiche locali se necessario.');
  return false;
 },[acceptCloudRow]);
 const restoreConflictBackup=useCallback(async()=>{
  if(!conflictBackup||conflictBackup.roomId!==roomId)return;
  const backup=conflictBackup;
  const ok=await persistCloudPayload(backup.roomId,backup.payload);
  if(ok){skipCloudWrite.current=true;applyRoomSnapshot(readRoomState(backup.payload))}
 },[conflictBackup,roomId,persistCloudPayload,applyRoomSnapshot]);
 useEffect(()=>{
  if(!roomId||!cloudReady||!supabase||!roomPayload)return;
  latestSaveRef.current={roomId,payload:roomPayload};
  if(skipCloudWrite.current){skipCloudWrite.current=false;dirtySaveRef.current=false;return}
  dirtySaveRef.current=true;
  setSyncStatus('pending');
  cancelPendingSave();
  const delay=won?0:350;
  saveTimerRef.current=setTimeout(()=>{
   saveTimerRef.current=null;
   persistCloudPayload(roomId,roomPayload);
  },delay);
  return cancelPendingSave;
 },[roomId,cloudReady,roomPayload,won,persistCloudPayload,cancelPendingSave]);
 useEffect(()=>{
  const flushOnExit=()=>{
   if(dirtySaveRef.current&&latestSaveRef.current){
    cancelPendingSave();
    persistCloudPayload(latestSaveRef.current.roomId,latestSaveRef.current.payload);
   }
  };
  const onVisibility=()=>{if(document.visibilityState==='hidden')flushOnExit()};
  window.addEventListener('pagehide',flushOnExit);
  document.addEventListener('visibilitychange',onVisibility);
  return()=>{window.removeEventListener('pagehide',flushOnExit);document.removeEventListener('visibilitychange',onVisibility)};
 },[cancelPendingSave,persistCloudPayload]);
 async function selectRoom(id){
  if(!id||id===roomId||roomBusy)return;
  setRoomBusy(true);setRoomError('');
  try{
   await openSharedRoom(id,{keepScreen:false});
   if(multiRoomReady)fetchMyRooms().then(setRooms).catch(()=>{});
  }catch(error){setRoomError(error.message||'Apertura stanza non riuscita.')}
  finally{setRoomBusy(false)}
 }
 async function createRoom(name){
  if(!supabase||!multiRoomReady)return {ok:false,error:'Aggiorna prima il database Supabase.'};
  setRoomBusy(true);setRoomError('');
  try{
   cancelPendingSave();
   const {data,error}=await supabase.rpc('create_darts_room',{p_room_name:name});
   if(error)throw error;
   setRooms(prev=>upsertRoomSummary(prev,data));
   await openSharedRoom(data.id,{keepScreen:true});
   return {ok:true,room:data};
  }catch(error){const msg=error.message||'Creazione stanza non riuscita.';setRoomError(msg);return {ok:false,error:msg}}
  finally{setRoomBusy(false)}
 }
 async function joinRoomByCode(code){
  if(!supabase||!multiRoomReady)return {ok:false,error:'Aggiorna prima il database Supabase.'};
  setRoomBusy(true);setRoomError('');
  try{
   cancelPendingSave();
   const {data,error}=await supabase.rpc('join_darts_room',{p_invite_code:code});
   if(error)throw error;
   const list=await fetchMyRooms();
   setRooms(list);
   await openSharedRoom(data.id,{keepScreen:true});
   return {ok:true,room:data};
  }catch(error){const msg=error.message||'Codice stanza non valido.';setRoomError(msg);return {ok:false,error:msg}}
  finally{setRoomBusy(false)}
 }
 async function renameRoomById(id,name){
  if(!supabase||!multiRoomReady)return {ok:false,error:'Aggiorna prima il database Supabase.'};
  setRoomBusy(true);setRoomError('');
  try{
   const {data,error}=await supabase.rpc('rename_darts_room',{p_room_id:id,p_room_name:name});
   if(error)throw error;
   setRooms(prev=>upsertRoomSummary(prev,data));
   return {ok:true,room:data};
  }catch(error){const msg=error.message||'Rinomina non riuscita.';setRoomError(msg);return {ok:false,error:msg}}
  finally{setRoomBusy(false)}
 }
 async function rotateRoomCodeById(id){
  if(!supabase||!multiRoomReady)return {ok:false,error:'Aggiorna prima il database Supabase.'};
  setRoomBusy(true);setRoomError('');
  try{
   const {data,error}=await supabase.rpc('rotate_darts_invite_code',{p_room_id:id});
   if(error)throw error;
   setRooms(prev=>upsertRoomSummary(prev,data));
   return {ok:true,room:data};
  }catch(error){const msg=error.message||'Cambio codice non riuscito.';setRoomError(msg);return {ok:false,error:msg}}
  finally{setRoomBusy(false)}
 }
 async function leaveRoomById(id){
  if(!supabase||!multiRoomReady)return {ok:false,error:'Aggiorna prima il database Supabase.'};
  setRoomBusy(true);setRoomError('');
  try{
   cancelPendingSave();
   const {error}=await supabase.rpc('leave_darts_room',{p_room_id:id});
   if(error)throw error;
   const remaining=rooms.filter(r=>r.id!==id);
   setRooms(remaining);
   if(id===roomId){
    if(remaining.length){await openSharedRoom(remaining[0].id,{keepScreen:true})}
    else{
     try{localStorage.removeItem('darts.roomId')}catch{}
     setRoomId(null);setCloudReady(false);setPlayers([]);setSelectedPlayers([]);setPlayerStats({});setMatchHistory([]);setTournaments([]);setScreen('gate');
    }
   }
   return {ok:true};
  }catch(error){const msg=error.message||'Uscita dalla stanza non riuscita.';setRoomError(msg);return {ok:false,error:msg}}
  finally{setRoomBusy(false)}
 }

 function beginSetup(){setSelectedPlayers([]);setScreen('setup')}
 function requestExitMatch(){if(won){if(tournamentLink){setFocusedTournament(tournamentLink.tournamentId);abortMatch()}else setScreen('home');return}if(matchPlayers.length)setShowAbortConfirm(true);else setScreen('home')}
 function abortMatch(){setTournamentLink(null);setLastTurn(null);setShowAbortConfirm(false);setDarts([]);setMatchThrows([]);setMatchPlayers([]);setMatchTeams([]);setTeamMode(false);setPlayerScores({});setActiveIndex(0);setTurn(1);setWon(false);setMessage('Tocca il bersaglio per segnare il primo lancio.');setScreen(tournamentLink?'tournament':'home')}
 function startMatch(mode,chosen,asTeams=false,link=null){
  const roster=chosen.length?chosen:[...players];
  if(!roster.length)return;
  if(asTeams?roster.length!==4:roster.length!==2)return;
  setTournamentLink(link);
  const teams=asTeams?[{name:'SQUADRA 1',players:[roster[0],roster[1]]},{name:'SQUADRA 2',players:[roster[2],roster[3]]}]:[];
  const turnOrder=asTeams?[roster[0],roster[2],roster[1],roster[3]]:roster;
  setTeamMode(asTeams);setMatchTeams(teams);setMatchMode(mode);setMatchPlayers(turnOrder);setPlayerScores(asTeams?{'team-0':mode,'team-1':mode}:Object.fromEntries(roster.map(player=>[player,mode])));
  setActiveIndex(0);setTurn(1);setDarts([]);setLastTurn(null);setMatchThrows([]);setWon(false);
  setMessage('Tocca il bersaglio per segnare il primo lancio.');setScreen('game');
 }
 async function resetAllStats(){
  if(!supabase||!roomId||!cloudReady){setResetMessage('Connessione al database non attiva. Riprova dopo la sincronizzazione.');return}
  if(!isRoomCreator){setResetMessage('Solo chi ha creato la stanza può eliminare statistiche e storico.');return}
  if(pinHash){
   const ok=await verifyPin(roomId,resetPinInput,pinHash);
   if(!ok){setResetMessage('PIN non corretto.');return}
  }
  if(resetInProgress.current)return;
  resetInProgress.current=true;setResetBusy(true);setResetMessage('');
  try{
   let rpcRes=await supabase.rpc('reset_darts_room_stats',{p_room_id:roomId,p_expected_revision:roomRevision.current});
   if(rpcRes.error&&isMissingRpcError(rpcRes.error)){
    rpcRes=await supabase.rpc('save_darts_room_state',{
     p_room_id:roomId,p_expected_revision:roomRevision.current,
     p_state:makeRoomStatePayload({...snapshot,stats:{},history:[]},motion)
    });
   }
   const {data,error}=rpcRes;
   if(error)throw error;
   if(!data?.saved)throw new Error('I dati della sala sono cambiati. Attendi la sincronizzazione e riprova.');
   roomRevision.current=Number(data.row.revision);
   skipCloudWrite.current=true;
   setPlayerStats({});setMatchHistory([]);setSelectedMatch(null);
   try{localStorage.setItem(roomStorageKey(roomId,'playerStats'),'{}');localStorage.setItem(roomStorageKey(roomId,'matchHistory'),'[]')}catch{}
   setShowResetConfirm(false);setResetPinInput('');setResetMessage('Statistiche e storico eliminati per questa stanza.');
  }catch(error){setResetMessage(error.message||'Eliminazione non riuscita. Riprova.')}
  finally{resetInProgress.current=false;setResetBusy(false)}
 }
 function addPlayer(value){const name=value.trim();if(!name||players.some(player=>player.toLowerCase()===name.toLowerCase()))return false;setPlayerNotice('');const next=[...players,name];setPlayers(next);return true}
 function commitRemovePlayer(name){
  setPlayerNotice('');
  setPlayers(current=>current.filter(player=>player!==name));
  setSelectedPlayers(current=>current.filter(player=>player!==name));
  return true;
 }
 function removePlayer(name){
  if(matchPlayers.includes(name)){
   setPlayerNotice(`Impossibile rimuovere "${name}" mentre è in corso una partita. Annulla o termina prima la partita.`);
   return false;
  }
  if(pinHash){
   setPinDialogError('');
   setPendingRemovePlayer(name);
   return false;
  }
  return commitRemovePlayer(name);
 }
 async function confirmRemovePlayerWithPin(pin){
  if(!pendingRemovePlayer)return;
  const ok=await verifyPin(roomId,pin,pinHash);
  if(!ok){setPinDialogError('PIN non corretto.');return}
  const target=pendingRemovePlayer;
  setPendingRemovePlayer(null);setPinDialogError('');
  commitRemovePlayer(target);
 }
 function renamePlayer(oldName,value){
  const name=value.trim();
  if(!name){setPlayerNotice('Il nome del giocatore non può essere vuoto.');return false}
  if(name===oldName)return true;
  if(players.some(player=>player!==oldName&&player.toLowerCase()===name.toLowerCase())){setPlayerNotice(`Esiste già un giocatore chiamato "${name}".`);return false}
  setPlayerNotice('');
  setTournaments(previous=>previous.map(t=>renameTournamentPlayer(t,oldName,name)));
  const next=players.map(player=>player===oldName?name:player);
  setPlayers(next);
  setSelectedPlayers(current=>current.map(player=>player===oldName?name:player));
  if(matchPlayers.includes(oldName)){
   setMatchPlayers(current=>current.map(player=>player===oldName?name:player));
   setMatchTeams(current=>current.map(team=>({...team,players:team.players.map(player=>player===oldName?name:player)})));
   setPlayerScores(current=>{if(!(oldName in current))return current;const updated={...current,[name]:current[oldName]};delete updated[oldName];return updated});
   setMatchThrows(current=>current.map(dart=>dart.player===oldName?{...dart,player:name}:dart));
   setLastTurn(current=>current&&current.player===oldName?{...current,player:name}:current);
  }
  if(playerStats[oldName]){const nextStats={...playerStats,[name]:playerStats[oldName]};delete nextStats[oldName];setPlayerStats(nextStats)}
  const renamedHistory=matchHistory.map(match=>{if(!match.players?.includes(oldName))return match;const results={...match.results};if(results[oldName]){results[name]=results[oldName];delete results[oldName]}return {...match,players:match.players.map(player=>player===oldName?name:player),winner:match.winner===oldName?name:match.winner,winners:match.winners?.map(player=>player===oldName?name:player),teams:match.teams?.map(team=>({...team,players:team.players.map(player=>player===oldName?name:player)})),results,dartLog:match.dartLog?.map(dart=>dart.player===oldName?{...dart,player:name}:dart)}});
  setMatchHistory(renamedHistory);
  setPlayerNotice(`Giocatore rinominato in "${name}". Storico, statistiche e tornei aggiornati.`);
  return true;
 }
 function finishMatch(winner,checkout,history,winningPlayers=[winner]){
  setPlayerStats(previous=>{const next={...previous};for(const player of matchPlayers){const throws=history.filter(item=>item.player===player),groups=new Map();for(const item of throws)groups.set(item.round,[...(groups.get(item.round)||[]),item]);const scored=[...groups.values()].reduce((sum,group)=>sum+(group.some(item=>item.bust)?0:group.reduce((subtotal,item)=>subtotal+item.score,0)),0),old=next[player]||{games:0,wins:0,scored:0,darts:0,bestCheckout:0};next[player]={games:old.games+1,wins:old.wins+(winningPlayers.includes(player)?1:0),scored:old.scored+scored,darts:old.darts+throws.length,bestCheckout:player===winner?Math.max(old.bestCheckout,checkout):old.bestCheckout}}return next});
  const results=Object.fromEntries(matchPlayers.map(player=>{const darts=history.filter(item=>item.player===player),points=getPlayerRoundScores(history,player).reduce((sum,value)=>sum+value,0);return [player,{points,darts:darts.length}]}));
  const winners=teamMode?(matchTeams[activeTeamIndex]?.players||[winner]):[winner],winnerTeam=teamMode?matchTeams[activeTeamIndex]?.name:null;
  if(tournamentLink)setTournaments(previous=>previous.map(t=>t.id===tournamentLink.tournamentId?recordTournamentWinner(t,tournamentLink.matchId,winner):t));
  const entry={tournamentLink,id:createId(),date:new Date().toISOString(),mode:matchMode,teamMode,teams:matchTeams,players:[...matchPlayers],winner,winners,winnerTeam,checkout,throws:history.length,results,dartLog:history};
  setMatchHistory(previous=>[entry,...previous]);
  setSelectedMatch(entry);
  setMatchDetailReturn(tournamentLink?'tournament':'home');
 }
 const hit=useCallback(result=>{
  if(won||turnBust||darts.length>=3)return;
  if(result.zone==='miss'&&!result.point)result={...result,point:offBoardPoint(darts.length)};
  const remainingBefore=score-total,{validFinish,bust}=evaluateThrow(remainingBefore,result),dart={...result,id:createId(),bust},history=[...matchThrows,{...result,player:activePlayer,score:dart.score,round:turn,remainingBefore,bust}];
  const is180=total+result.score===180&&!bust;
  if(audioSettings.voice)announceScore({score:result.score,bust,win:validFinish,is180,zone:result.zone,number:result.number,style:audioSettings.style,bySector:audioSettings.bySector});
  setDarts(current=>[...current,dart]);setMatchThrows(history);
  setMessage(bust?'BUST · Il punteggio torna a inizio turno.':validFinish?'HAI VINTO!':dart.label+' · '+dart.score+' punti');
  if(validFinish){setWon(true);finishMatch(activePlayer,remainingBefore,history,teamMode?(matchTeams[activeTeamIndex]?.players||[activePlayer]):[activePlayer])}
 },[won,turnBust,darts.length,score,total,matchThrows,activePlayer,matchPlayers,teamMode,matchTeams,activeTeamIndex,audioSettings,tournamentLink]);
 function undo(){if(darts.length&&!won){setDarts(current=>current.slice(0,-1));setMatchThrows(current=>current.slice(0,-1));setMessage('Lancio annullato. Tocca il bersaglio.')}}
 function nextTurn(){if(darts.length<3&&!won&&!turnBust)return;setLastTurn({darts:[...darts],player:activePlayer,turn});if(audioSettings.voice&&audioSettings.style==='caller'&&audioSettings.turnTotal!==false&&!turnBust&&!won)announceCallerTurn(total);if(won){if(tournamentLink)setFocusedTournament(tournamentLink.tournamentId);abortMatch();setScreen('matchDetail');return}const result=turnBust?score:score-total,scoreKey=teamMode?`team-${activeTeamIndex}`:activePlayer;setPlayerScores(current=>({...current,[scoreKey]:result<0||result===1?score:result}));setDarts([]);const nextIndex=(activeIndex+1)%matchPlayers.length;setActiveIndex(nextIndex);if(nextIndex===0)setTurn(current=>current+1);setMessage('Tocca il bersaglio per il prossimo lancio.')}
 function togglePlayer(name,limit=Infinity){setSelectedPlayers(current=>current.includes(name)?current.length>1?current.filter(player=>player!==name):current:current.length<limit?[...current,name]:current)}
 if(screen==='gate')return <RoomGateScreen motion={motion} busy={roomBusy||roomLoading} error={roomError} onCreate={async name=>{const res=await createRoom(name);if(res?.ok)setScreen('rooms');return res}} onJoin={async code=>{const res=await joinRoomByCode(code);if(res?.ok)setScreen('home');return res}}/>;
 if(screen==='home')return <HomeScreen motion={motion} roomLoading={roomLoading} roomError={roomError} onRetry={autoJoinSharedRoom} onStart={beginSetup} onStats={()=>setScreen('stats')} onSettings={()=>setScreen('settings')} onTournament={()=>setScreen('tournament')} onRooms={()=>setScreen('rooms')} roomName={activeRoomName}/>;
 if(screen==='rooms')return <MenuSubpage title="STANZE" kicker="GIOCATORI E STATISTICHE ISOLATI" motion={motion} onBack={()=>setScreen('home')} wide syncStatus={syncStatus} hasRoom={!!roomId&&cloudReady} hasConflict={!!conflictBackup&&conflictBackup.roomId===roomId} onRestore={restoreConflictBackup}><RoomsPanel rooms={rooms} activeRoomId={roomId} activePlayersCount={players.length} activeStatsCount={matchHistory.length} multiRoomReady={multiRoomReady} busy={roomBusy||roomLoading} onSelect={selectRoom} onCreate={createRoom} onJoin={joinRoomByCode} onRename={renameRoomById} onRotateCode={rotateRoomCodeById} onLeave={leaveRoomById}/>{roomError&&<p className="room-error" role="alert">{roomError}</p>}</MenuSubpage>;
 if(screen==='tournament')return <MenuSubpage title="TORNEO" kicker={activeRoomName?`ELIMINAZIONE DIRETTA · ${activeRoomName.toUpperCase()}`:"ELIMINAZIONE DIRETTA"} motion={motion} onBack={()=>setScreen('home')} wide><div className="tournament-dashboard"><TournamentPanel key={focusedTournament||'default'} players={players} tournaments={tournaments} initialId={focusedTournament} onCreate={data=>{const id=createId(),t=createTournament({id,...data});setTournaments(old=>[t,...old]);return id}} onUpdate={(id,data)=>setTournaments(old=>old.map(t=>t.id===id?updateTournament(t,data):t))} onDelete={id=>{setTournaments(old=>old.filter(t=>t.id!==id));setFocusedTournament(cur=>cur===id?null:cur)}} onPlay={(t,m)=>{setFocusedTournament(t.id);startMatch(t.mode,[m.a,m.b],false,{tournamentId:t.id,matchId:m.id})}}/></div></MenuSubpage>;
 if(screen==='setup')return <SetupScreen players={players} selectedPlayers={selectedPlayers} onToggle={togglePlayer} onStart={startMatch} onBack={()=>setScreen('home')} onGoSettings={()=>setScreen('settings')} roomName={activeRoomName} motion={motion}/>;
 if(screen==='stats'){
  const names=[...new Set([...players,...Object.keys(playerStats)])];
  return <MenuSubpage title="STATISTICHE" kicker={activeRoomName?`GIOCATORI E STORICO · ${activeRoomName.toUpperCase()}`:"GIOCATORI E STORICO"} motion={motion} onBack={()=>setScreen('home')} wide>
   <div className="stats-workspace">
    <div className="stats-section-switch" role="group" aria-label="Sezione statistiche">
     <button type="button" className={statsTab==='players'?'is-active':''} aria-pressed={statsTab==='players'} onClick={()=>setStatsTab('players')}><span>01</span><strong>GIOCATORI</strong><small>Statistiche e confronto</small><b>{names.length}</b></button>
     <button type="button" className={statsTab==='history'?'is-active':''} aria-pressed={statsTab==='history'} onClick={()=>setStatsTab('history')}><span>02</span><strong>STORICO PARTITE</strong><small>Risultati e riepiloghi</small><b>{matchHistory.length}</b></button>
    </div>
    {statsTab==='players'?<section className="stats-tab-panel" aria-label="Statistiche giocatori">
     <header className="stats-panel-heading"><div><span>PROFILI</span><h2>Statistiche giocatori</h2><p>Apri un profilo per vedere andamento e partite recenti.</p></div><b>{names.length.toString().padStart(2,'0')} GIOCATORI</b></header>
     <PlayerComparison history={matchHistory} names={names}/>
     <LeaderboardPanel history={matchHistory} names={names}/>
     <div className="stats-player-grid">{names.length?names.map(name=><PlayerStatCard key={name} name={name} stats={playerStats[name]||{games:0,wins:0,scored:0,darts:0,bestCheckout:0}} onClick={()=>{setSelectedPlayer(name);setStatsTab('players');setScreen('playerStats')}}/>):<p className="empty-players">Aggiungi giocatori in Impostazioni per iniziare.</p>}</div>
    </section>:<section className="stats-tab-panel" aria-label="Storico partite">
     <header className="stats-panel-heading"><div><span>ARCHIVIO</span><h2>Storico partite</h2><p>Apri una partita per consultare il riepilogo completo.</p></div><b>{matchHistory.length.toString().padStart(2,'0')} PARTITE</b></header>
     <MatchHistoryArchive history={matchHistory} tournaments={tournaments} onOpenMatch={match=>{setSelectedMatch(match);setMatchDetailReturn('stats');setStatsTab('history');setScreen('matchDetail')}}/>
    </section>}
   </div>
  </MenuSubpage>
 }
 if(screen==='playerStats')return <PlayerAdvancedStats name={selectedPlayer} stats={playerStats[selectedPlayer]||{games:0,wins:0,scored:0,darts:0,bestCheckout:0}} history={matchHistory} tournaments={tournaments} onBack={()=>setScreen('stats')} onMatchClick={match=>{setSelectedMatch(match);setMatchDetailReturn('playerStats');setScreen('matchDetail')}} motion={motion}/>;
 if(screen==='matchDetail'&&selectedMatch)return <MatchDetail match={selectedMatch} onBack={()=>setScreen(matchDetailReturn)} onRematch={()=>{const roster=selectedMatch.teamMode&&selectedMatch.teams?.length?selectedMatch.teams.flatMap(team=>team.players):selectedMatch.players||[];startMatch(selectedMatch.mode,roster,!!selectedMatch.teamMode)}} motion={motion}/>;
 if(screen==='settings')return <MenuSubpage title="IMPOSTAZIONI" kicker={activeRoomName?`GIOCATORI E PREFERENZE · ${activeRoomName.toUpperCase()}`:"GIOCATORI E PREFERENZE"} motion={motion} onBack={()=>setScreen('home')} wide syncStatus={syncStatus} hasRoom={!!roomId&&cloudReady} hasConflict={!!conflictBackup&&conflictBackup.roomId===roomId} onRestore={restoreConflictBackup}><div className="settings-dashboard">
  <section className="settings-dashboard-card settings-players-card"><div className="settings-dashboard-card-head"><div><span>ROSTER</span><h2>Giocatori</h2><p>Aggiungi, rinomina o rimuovi i giocatori della stanza attiva.</p></div><b>{players.length.toString().padStart(2,'0')}</b></div><PlayerSettings players={players} onAdd={addPlayer} onRemove={removePlayer} onRename={renamePlayer} notice={playerNotice}/></section>
  <div className="settings-dashboard-side"><section className="settings-dashboard-card settings-audio-card"><div className="settings-dashboard-card-head"><div><span>PREFERENZE</span><h2>Audio e aspetto</h2></div></div><div className="settings-list settings-preferences">
   <button type="button" className="setting-row" role="switch" aria-checked={audioSettings.voice} onClick={()=>{if(!audioSettings.voice)testVoice(audioSettings.style).then(ok=>setAudioStatus(ok?'Voce attivata.':'Audio vocale bloccato. Usa Prova voce.'));setAudioSettings(s=>({...s,voice:!s.voice}))}}><span><b>Annunciatore vocale</b><small>Legge il punteggio di ogni lancio</small></span><span className={'switch '+(audioSettings.voice?'switch-on':'')}><i/></span></button>
   <label className="voice-style-select">Stile della voce<select value={audioSettings.style} onChange={e=>setAudioSettings(s=>({...s,style:e.target.value}))}><option value="it">Italiano sintetico</option><option value="arena">Arena · inglese sintetico</option>{callerInfo&&<option value="caller">Darts Caller · {callerInfo.name}</option>}</select></label>
   <div className="audio-tests"><button type="button" className="board-view-button" onClick={()=>{setAudioStatus('Prova voce in corso…');testVoice(audioSettings.style).then(ok=>setAudioStatus(ok?'Clip vocale riprodotta.':'Riproduzione vocale bloccata. Controlla volume e permessi audio.'))}}>PROVA VOCE</button><span role="status">{audioStatus}</span></div>
   <section className="caller-import"><div className="setup-section-title">DARTS CALLER <span>{callerInfo?callerInfo.name:'ARTHUR'}</span></div><p>Importa un pacchetto audio per cambiare la voce predefinita.</p><label className="board-view-button caller-file-label">IMPORTA PACCHETTO<input type="file" accept=".zip,.mp3,.wav,audio/mpeg,audio/wav" multiple disabled={callerBusy} onChange={e=>{importCallerFiles(e.target.files);e.target.value=''}}/></label>{callerInfo&&!callerInfo.builtin&&<button type="button" className="undo-btn caller-remove" disabled={callerBusy} onClick={deleteCallerPack}>RIPRISTINA ARTHUR</button>}{audioSettings.style==='caller'&&<><button type="button" className="setting-row" role="switch" aria-checked={!!audioSettings.bySector} onClick={()=>setAudioSettings(s=>({...s,bySector:!s.bySector}))}><span><b>Annuncia il settore</b><small>Ad esempio “Treble 20” invece di “60”</small></span><span className={'switch '+(audioSettings.bySector?'switch-on':'')}><i/></span></button><button type="button" className="setting-row" role="switch" aria-checked={audioSettings.turnTotal!==false} onClick={()=>setAudioSettings(s=>({...s,turnTotal:s.turnTotal===false}))}><span><b>Totale del turno</b><small>Annuncia i punti dopo il terzo lancio</small></span><span className={'switch '+(audioSettings.turnTotal!==false?'switch-on':'')}><i/></span></button></>}</section>
   <button type="button" className="setting-row" role="switch" aria-checked={motion} onClick={()=>setMotion(value=>!value)}><span><b>Animazione dello sfondo</b><small>Movimento ambientale della home</small></span><span className={'switch '+(motion?'switch-on':'')}><i/></span></button>
  </div></section>
  <section className="settings-dashboard-card settings-security-card"><div className="settings-dashboard-card-head"><div><span>PROTEZIONE</span><h2>PIN e gestione dati</h2><p>Il PIN vale per la stanza attiva.</p></div></div><PinSettingsSection hasPin={!!pinHash} roomId={roomId} pinHash={pinHash} onSavePinHash={setPinHash}/><section className="settings-reset"><div className="setup-section-title">GESTIONE DATI</div><p>{isRoomCreator?'Elimina statistiche e storico della stanza; i giocatori resteranno registrati.':'Solo chi ha creato la stanza può eliminare statistiche e storico.'}</p><button type="button" className="abort-confirm" disabled={!isRoomCreator} onClick={()=>{setResetMessage('');setResetPinInput('');setShowResetConfirm(true)}}>ELIMINA STATISTICHE E STORICO</button>{resetMessage&&!showResetConfirm&&<p role="status">{resetMessage}</p>}</section></section></div>
  {pendingRemovePlayer&&<PinConfirmDialog title={`Rimuovere "${pendingRemovePlayer}"?`} description="Inserisci il PIN della stanza per confermare la rimozione del giocatore." confirmLabel="RIMUOVI" error={pinDialogError} onCancel={()=>{setPendingRemovePlayer(null);setPinDialogError('')}} onConfirm={confirmRemovePlayerWithPin}/>}
  {showResetConfirm&&<div className="abort-dialog-backdrop"><section className="abort-dialog" role="alertdialog" aria-modal="true" aria-labelledby="reset-title" aria-describedby="reset-description"><h2 id="reset-title">Eliminare tutti i dati?</h2><p id="reset-description">Le statistiche e lo storico di tutti i giocatori di questa stanza saranno cancellati. Questa operazione è permanente.</p>{pinHash&&<input className="pin-input" type="password" inputMode="numeric" autoComplete="off" maxLength={6} placeholder="PIN della stanza" aria-label="Inserisci PIN per confermare" value={resetPinInput} onChange={e=>{setResetPinInput(normalizePin(e.target.value));setResetMessage('')}} autoFocus/>}{resetMessage&&<p role="alert">{resetMessage}</p>}<div className="abort-dialog-actions"><button type="button" className="abort-continue" disabled={resetBusy} onClick={()=>{setShowResetConfirm(false);setResetPinInput('')}}>ANNULLA</button><button type="button" className="abort-confirm" disabled={resetBusy||(!!pinHash&&!isValidPin(resetPinInput))} onClick={resetAllStats}>{resetBusy?'ELIMINAZIONE…':'ELIMINA TUTTO'}</button></div></section></div>}
  {roomError&&<p className="settings-save-error" role="alert">{roomError}</p>}
 </div></MenuSubpage>;
 const liveScore=turnBust?score:Math.max(0,score-total);
 const liveEntries=teamMode?matchTeams.map((team,index)=>({id:`team-${index}`,name:team.name,sublabel:index===activeTeamIndex?activePlayer:undefined,active:index===activeTeamIndex,score:index===activeTeamIndex?liveScore:(playerScores[`team-${index}`]??matchMode)})):matchPlayers.map((player,index)=>({id:player,name:player,active:index===activeIndex,score:index===activeIndex?liveScore:(playerScores[player]??matchMode)}));
 const currentTournament=tournamentLink?tournaments.find(t=>t.id===tournamentLink.tournamentId):null;
 const championWin=!!currentTournament&&currentTournament.rounds.at(-1)?.[0]?.id===tournamentLink?.matchId;
 const victoryName=teamMode?(matchTeams[activeTeamIndex]?.name||activePlayer):activePlayer;
 return <main className="match-page">{won&&!celebrationDismissed&&<VictoryCelebration champion={championWin} name={victoryName} subtitle={championWin?currentTournament.name:teamMode?(matchTeams[activeTeamIndex]?.players||[]).join(' · '):null} checkout={matchThrows.at(-1)?.remainingBefore} mode={matchMode} onClose={closeCelebration} onContinue={nextTurn} onRematch={()=>{const roster=teamMode&&matchTeams.length?matchTeams.flatMap(team=>team.players):matchPlayers;setCelebrationDismissed(false);startMatch(matchMode,roster,teamMode)}}/>}{roomError&&<div className="game-sync-error" role="alert"><span>{roomError}</span>{conflictBackup&&conflictBackup.roomId===roomId&&<button type="button" className="board-view-button" onClick={restoreConflictBackup}>Ripristina le mie modifiche</button>}</div>}{showAbortConfirm&&<AbortMatchDialog onCancel={()=>setShowAbortConfirm(false)} onConfirm={abortMatch}/>}<MatchBoardScreen entries={liveEntries} matchMode={matchMode} teamMode={teamMode} activePlayer={activePlayer} darts={darts} lastTurn={lastTurn} total={total} liveScore={liveScore} turn={turn} won={won} turnBust={turnBust} message={message} onHit={hit} onUndo={undo} onNext={nextTurn} onBack={requestExitMatch} tournamentLink={tournamentLink} celebrationDismissed={celebrationDismissed} onReplayCelebration={()=>setCelebrationDismissed(false)} syncStatus={syncStatus} hasRoom={!!roomId&&cloudReady} hasConflict={!!conflictBackup&&conflictBackup.roomId===roomId} onRestore={restoreConflictBackup}/></main>
}createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);


