import React,{useState} from 'react';
import {ArrowLeft,ArrowRight,Pencil,Trash2,Trophy} from 'lucide-react';

export default function TournamentPanel({players,tournaments,initialId,onCreate,onUpdate,onDelete,onPlay}){
 const [creating,setCreating]=useState(false);
 const [viewing,setViewing]=useState(false);
 const [editing,setEditing]=useState(false);
 const [confirmDelete,setConfirmDelete]=useState(false);
 const [selectedId,setSelectedId]=useState(initialId||tournaments[0]?.id);
 const [selected,setSelected]=useState([]);
 const [name,setName]=useState('Torneo tra amici');
 const [mode,setMode]=useState(301);
 const tournament=tournaments.find(t=>t.id===selectedId)||tournaments[0];
 const toggle=player=>setSelected(current=>current.includes(player)?current.filter(p=>p!==player):[...current,player]);
 const openCreate=()=>{
  setViewing(false);setEditing(false);setConfirmDelete(false);setName('Torneo tra amici');setMode(301);setSelected([]);setCreating(true);
 };
 const openEdit=()=>{
  if(!tournament)return;
  setCreating(false);setConfirmDelete(false);setName(tournament.name);setSelected([...tournament.players]);setEditing(true);
 };
 const create=event=>{
  event.preventDefault();
  if(selected.length<2||!name.trim())return;
  const id=onCreate({name,mode,players:selected});
  setSelectedId(id);setCreating(false);setViewing(false);setSelected([]);
 };
 const saveEdit=event=>{
  event.preventDefault();
  if(!tournament||selected.length<2||!name.trim())return;
  onUpdate?.(tournament.id,{name,players:selected});
  setEditing(false);setSelected([]);
 };
 const handleDelete=()=>{
  if(!tournament)return;
  const deletedId=tournament.id;
  const remaining=tournaments.filter(t=>t.id!==deletedId);
  onDelete?.(deletedId);
  setConfirmDelete(false);setEditing(false);
  if(remaining.length)setSelectedId(remaining[0].id);
  else setSelectedId(undefined);
  setViewing(false);
 };
 if(creating)return <form className="tournament-form tournament-create-form" onSubmit={create}>
  <div className="tournament-form-grid"><section className="tournament-form-settings">
   <div className="setup-section-title">NUOVO TORNEO <span>IMPOSTAZIONI</span></div>
   <label>Nome del torneo<input value={name} onChange={e=>setName(e.target.value)} maxLength={50} required/></label>
   <div className="setup-section-title">FORMULA <span>ELIMINAZIONE DIRETTA</span></div>
   <div className="game-type-picker">{[301,501].map(value=><button type="button" key={value} className={mode===value?'game-type-selected':''} onClick={()=>setMode(value)}>{value} · DOPPIO OUT</button>)}</div>
   <p>Il sorteggio degli incontri avviene alla creazione. Gli eventuali passaggi automatici sono indicati nel tabellone.</p>
  </section><section className="tournament-form-roster">
   <div className="setup-section-title">ISCRITTI <span>{selected.length} SELEZIONATI</span></div>
   <div className="player-picker">{players.map(player=><button type="button" key={player} className={'player-chip '+(selected.includes(player)?'player-chip-selected':'')} onClick={()=>toggle(player)}><span className="player-initial">{player[0].toUpperCase()}</span><span>{player}</span><span className="player-check">{selected.includes(player)?'✓':'+'}</span></button>)}</div>
   {players.length<2&&<p>Aggiungi almeno due giocatori in Impostazioni.</p>}
  </section></div>
  <div className="tournament-form-actions"><button className="start-match" disabled={selected.length<2||!name.trim()}><Trophy size={17}/> CREA TORNEO</button>{tournaments.length>0&&<button type="button" className="board-view-button" onClick={()=>setCreating(false)}>ANNULLA</button>}</div>
 </form>;
 if(!tournaments.length)return <section className="tournament-library"><header className="tournament-library-header"><div><span>RACCOLTA</span><h2>I tuoi tornei</h2><p>Crea un torneo oppure torna qui per gestire quelli salvati.</p></div><button type="button" className="start-match" onClick={openCreate}><Trophy size={16}/> NUOVO TORNEO</button></header><div className="tournament-library-empty"><Trophy size={24}/><b>Nessun torneo salvato</b><span>Il primo torneo apparirà qui dopo la creazione.</span></div></section>;
 if(!viewing)return <section className="tournament-library"><header className="tournament-library-header"><div><span>RACCOLTA</span><h2>I tuoi tornei</h2><p>Seleziona un torneo per aprire il riepilogo e il tabellone.</p></div><button type="button" className="start-match" onClick={openCreate}><Trophy size={16}/> NUOVO TORNEO</button></header><div className="tournament-library-grid">{tournaments.map(item=>{const rounds=item.rounds||[],allMatches=rounds.flat(),done=allMatches.filter(match=>match.done).length,total=allMatches.length,complete=!!rounds.at(-1)?.[0]?.done,progress=total?Math.round(done/total*100):0;return <button type="button" className={'tournament-library-card '+(item.id===selectedId?'is-selected':'')} key={item.id} onClick={()=>{setSelectedId(item.id);setViewing(true)}}><span className="tournament-library-card-top"><small>{complete?'COMPLETATO':done?'IN CORSO':'PRONTO'}</small><ArrowRight size={17}/></span><b>{item.name}</b><span className="tournament-library-card-meta">{item.mode} · DOPPIO OUT · {item.players.length} GIOCATORI</span><span className="tournament-library-card-progress"><i><span style={{width:`${progress}%`}}/></i><small>{done}/{total} INCONTRI</small></span></button>})}</div></section>;
 if(editing){
  const editablePlayers=[...new Set([...players,...tournament.players])];
  const prevSet=new Set(tournament.players);
  const playersChanged=selected.length!==prevSet.size||selected.some(player=>!prevSet.has(player));
  const hasPlayedMatches=tournament.rounds.some(round=>round.some(match=>match.done&&!match.bye));
  return <form className="tournament-form tournament-edit-form" onSubmit={saveEdit}>
   <div className="setup-section-title">MODIFICA TORNEO <span>{tournament.mode} · DOPPIO OUT</span></div>
   <div className="tournament-form-grid"><section className="tournament-form-settings"><label>Nome del torneo<input value={name} onChange={e=>setName(e.target.value)} maxLength={50} required/></label></section><section className="tournament-form-roster">
   <div className="setup-section-title">ISCRITTI <span>{selected.length} SELEZIONATI</span></div>
   <div className="player-picker">{editablePlayers.map(player=><button type="button" key={player} className={'player-chip '+(selected.includes(player)?'player-chip-selected':'')} onClick={()=>toggle(player)}><span className="player-initial">{player[0].toUpperCase()}</span><span>{player}</span><span className="player-check">{selected.includes(player)?'✓':'+'}</span></button>)}</div>
   {editablePlayers.length<2&&<p>Aggiungi almeno due giocatori in Impostazioni.</p>}
   </section></div>
   {playersChanged&&hasPlayedMatches?<p className="tournament-warning" role="alert">Attenzione: aggiungendo o rimuovendo giocatori il tabellone verrà rigenerato con un nuovo sorteggio e i risultati esistenti verranno azzerati.</p>:playersChanged?<p>Modificando i giocatori verrà generato un nuovo sorteggio del tabellone.</p>:<p>Modificando solo il nome, il tabellone e i risultati restano invariati.</p>}
   <div className="tournament-edit-actions tournament-form-actions">
    <button className="start-match" disabled={selected.length<2||!name.trim()}><Pencil size={16}/> SALVA MODIFICHE</button>
    <button type="button" className="board-view-button" onClick={()=>setEditing(false)}>Annulla</button>
   </div>
  </form>;
 }
 const champion=tournament.rounds.at(-1)?.[0];
 const matchCount=tournament.rounds.reduce((sum,round)=>sum+round.length,0);
 const completedCount=tournament.rounds.reduce((sum,round)=>sum+round.filter(match=>match.done).length,0);
 const progress=matchCount?Math.round(completedCount/matchCount*100):0;
 const activeRoundIndex=tournament.rounds.findIndex(round=>round.some(match=>!match.done));
 const upcomingMatch=tournament.rounds.flatMap((round,index)=>round.map(match=>({...match,roundIndex:index}))).find(match=>!match.done&&!match.bye&&match.a&&match.b);
 const roundTitle=index=>{const round=tournament.rounds[index];return round?.length===1?'Finale':round?.length===2?'Semifinali':round?.length===4?'Quarti di finale':`Turno ${index+1}`};
 const isComplete=!!champion?.done;
 return <section className="tournament-panel">
  {confirmDelete&&<div className="abort-dialog-backdrop" role="presentation"><section className="abort-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-tournament-title" aria-describedby="delete-tournament-desc">
   <div className="menu-eyebrow"><span/> GESTIONE TORNEO</div>
   <h2 id="delete-tournament-title">Eliminare “{tournament.name}”?</h2>
   <p id="delete-tournament-desc">Il tabellone e i risultati di questo torneo verranno rimossi definitivamente.</p>
   <div className="abort-dialog-actions">
    <button type="button" className="abort-continue" onClick={()=>setConfirmDelete(false)}>ANNULLA</button>
    <button type="button" className="abort-confirm" onClick={handleDelete}>ELIMINA TORNEO</button>
   </div>
  </section></div>}
  <div className="tournament-toolbar"><button type="button" className="page-back tournament-library-back" onClick={()=>{setViewing(false);setEditing(false)}}><span className="page-back-icon"><ArrowLeft size={16}/></span><span>TUTTI I TORNEI</span></button><button type="button" className="board-view-button" onClick={openCreate}><Trophy size={15}/> NUOVO TORNEO</button></div>
  <div className="tournament-summary tournament-dashboard-hero">
   <div className="tournament-summary-top">
    <div className="tournament-summary-title"><span>TORNEO ATTIVO</span><b>{tournament.name}</b><small>{tournament.mode} · DOPPIO OUT · {tournament.players.length} GIOCATORI</small></div>
    <div className="tournament-summary-actions">
     <button type="button" className="board-view-button" onClick={openEdit} aria-label="Modifica torneo"><Pencil size={14}/> MODIFICA</button>
     <button type="button" className="board-view-button tournament-delete-btn" onClick={()=>setConfirmDelete(true)} aria-label="Elimina torneo"><Trash2 size={14}/> ELIMINA</button>
    </div>
   </div>
   <div className="tournament-dashboard-kpis"><article><span>STATO</span><b className={isComplete?'is-complete':''}>{isComplete?'COMPLETATO':completedCount?'IN CORSO':'PRONTO'}</b><small>{isComplete?'Campione proclamato':completedCount?'Torneo avviato':'Pronto a iniziare'}</small></article><article><span>AVANZAMENTO</span><b>{completedCount}<small> / {matchCount}</small></b><div className="tournament-progress"><i style={{width:`${progress}%`}}/></div></article><article><span>ISCRITTI</span><b>{tournament.players.length}</b><small>Giocatori</small></article><article><span>TURNI</span><b>{tournament.rounds.length}</b><small>{activeRoundIndex<0?'Tutti completati':roundTitle(activeRoundIndex)}</small></article></div>
  </div>
  <section className="tournament-next-match">
   <div><span className="tournament-next-kicker">{isComplete?'TORNEO CONCLUSO':upcomingMatch?'PROSSIMO INCONTRO':'STATO DEL TABELLONE'}</span><b>{isComplete?`Campione · ${champion.winner}`:upcomingMatch?roundTitle(upcomingMatch.roundIndex):'In attesa dei risultati'}</b><small>{isComplete?'Complimenti al vincitore':upcomingMatch?'L’incontro è pronto per essere giocato':'Completa gli incontri disponibili per avanzare al turno successivo.'}</small></div>
   {upcomingMatch&&<><strong className="tournament-next-players">{upcomingMatch.a}<i>VS</i>{upcomingMatch.b}</strong><button type="button" className="start-match" onClick={()=>onPlay(tournament,upcomingMatch)}><Trophy size={15}/> GIOCA ORA <ArrowRight size={14}/></button></>}
  </section>
  <div className="tournament-bracket-head"><div><div className="setup-section-title">TABELLONE <span>{tournament.rounds.length} TURNI</span></div><p>Seleziona un incontro disponibile per registrare il vincitore.</p></div><span className="tournament-bracket-progress">{progress}% COMPLETATO</span></div>
  <div className="tournament-rounds">{tournament.rounds.map((round,index)=><section className="tournament-round" key={index}>
   <h2>{round.length===1?'Finale':round.length===2?'Semifinali':round.length===4?'Quarti di finale':'Turno '+(index+1)}</h2>
   {round.map(match=><article className="tournament-match" key={match.id}>
    {[match.a,match.b].map((player,i)=><div key={i} className={player&&match.done&&match.winner===player?'tournament-winner':''}>{player||'Da definire'}{player&&match.done&&match.winner===player&&<span>✓</span>}</div>)}
    {match.bye?<small>Passaggio automatico</small>:match.done?<small>Completato</small>:match.a&&match.b?<button className="board-view-button" onClick={()=>onPlay(tournament,match)}>Gioca <ArrowRight size={14}/></button>:<small>In attesa</small>}
   </article>)}
  </section>)}</div>
 </section>;
}
