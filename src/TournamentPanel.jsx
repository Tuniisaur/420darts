import React,{useState} from 'react';
import {ArrowRight,Trophy} from 'lucide-react';

export default function TournamentPanel({players,tournaments,initialId,onCreate,onPlay}){
 const [creating,setCreating]=useState(!tournaments.length);
 const [selectedId,setSelectedId]=useState(initialId||tournaments[0]?.id);
 const [selected,setSelected]=useState([]);
 const [name,setName]=useState('Torneo tra amici');
 const [mode,setMode]=useState(301);
 const tournament=tournaments.find(t=>t.id===selectedId)||tournaments[0];
 const toggle=player=>setSelected(current=>current.includes(player)?current.filter(p=>p!==player):[...current,player]);
 const create=event=>{
  event.preventDefault();
  if(selected.length<2)return;
  const id=onCreate({name,mode,players:selected});
  setSelectedId(id);setCreating(false);setSelected([]);
 };
 if(creating)return <form className="tournament-form" onSubmit={create}>
  <label>Nome del torneo<input value={name} onChange={e=>setName(e.target.value)} maxLength={50} required/></label>
  <div className="setup-section-title">FORMULA <span>ELIMINAZIONE DIRETTA</span></div>
  <div className="game-type-picker">{[301,501].map(value=><button type="button" key={value} className={mode===value?'game-type-selected':''} onClick={()=>setMode(value)}>{value} · DOPPIO OUT</button>)}</div>
  <div className="setup-section-title">ISCRITTI <span>{selected.length} SELEZIONATI</span></div>
  <div className="player-picker">{players.map(player=><button type="button" key={player} className={'player-chip '+(selected.includes(player)?'player-chip-selected':'')} onClick={()=>toggle(player)}><span className="player-initial">{player[0].toUpperCase()}</span><span>{player}</span><span className="player-check">{selected.includes(player)?'✓':'+'}</span></button>)}</div>
  {players.length<2&&<p>Aggiungi almeno due giocatori in Impostazioni.</p>}
  <p>Il sorteggio degli incontri avviene alla creazione. Gli eventuali passaggi automatici sono indicati nel tabellone.</p>
  <button className="start-match" disabled={selected.length<2||!name.trim()}><Trophy size={17}/> CREA TORNEO</button>
  {tournaments.length>0&&<button type="button" className="board-view-button" onClick={()=>setCreating(false)}>Annulla</button>}
 </form>;
 if(!tournament)return <button className="start-match" onClick={()=>setCreating(true)}>Crea torneo</button>;
 const champion=tournament.rounds.at(-1)?.[0];
 return <section className="tournament-panel">
  <div className="tournament-toolbar"><select aria-label="Seleziona torneo" value={tournament.id} onChange={e=>setSelectedId(e.target.value)}>{tournaments.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select><button className="board-view-button" onClick={()=>setCreating(true)}>+ Nuovo torneo</button></div>
  <div className="tournament-summary"><b>{tournament.name}</b><span>{tournament.mode} · DOPPIO OUT · {tournament.players.length} GIOCATORI</span>{champion?.done&&<strong><Trophy size={17}/> Campione: {champion.winner}</strong>}</div>
  <div className="tournament-rounds">{tournament.rounds.map((round,index)=><section className="tournament-round" key={index}>
   <h2>{round.length===1?'Finale':round.length===2?'Semifinali':round.length===4?'Quarti di finale':'Turno '+(index+1)}</h2>
   {round.map(match=><article className="tournament-match" key={match.id}>
    {[match.a,match.b].map((player,i)=><div key={i} className={player&&match.done&&match.winner===player?'tournament-winner':''}>{player||'Da definire'}{player&&match.done&&match.winner===player&&<span>✓</span>}</div>)}
    {match.bye?<small>Passaggio automatico</small>:match.done?<small>Completato</small>:match.a&&match.b?<button className="board-view-button" onClick={()=>onPlay(tournament,match)}>Gioca <ArrowRight size={14}/></button>:<small>In attesa</small>}
   </article>)}
  </section>)}</div>
 </section>;
}
