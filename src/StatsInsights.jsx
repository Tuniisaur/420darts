import React, { useMemo, useState } from 'react';
import { NUMBERS } from './boardScoring.js';

const percent = (hits, total) => total ? Math.round(hits / total * 100) + '%' : '—';
const isDouble = d => d.zone === 'double' || d.zone === 'bull';
const finish = d => isDouble(d) && d.score === d.remainingBefore && !d.bust;
export const canFinishInOne = remaining => remaining === 50 || (remaining >= 2 && remaining <= 40 && remaining % 2 === 0);

export function playerInsights(history, name) {
 const games = history.filter(m => m.players?.includes(name));
 const logs = games.flatMap(m => (m.dartLog || []).filter(d => d.player === name));
 const trend = games.slice(0, 10).reverse().map(m => {
  const darts = (m.dartLog || []).filter(d => d.player === name);
  const rounds = new Map();
  for (const d of darts) rounds.set(d.round, [...(rounds.get(d.round) || []), d]);
  const points = [...rounds.values()].reduce((s, group) => s + (group.some(d => d.bust) ? 0 : group.reduce((v,d) => v + d.score, 0)), 0);
  return { id:m.id, date:m.date, average:darts.length ? Math.round(points / darts.length * 30) / 10 : null };
 });
 const attempts = logs.filter(d => d.doubleAttempt === true && !!d.doubleTarget);
 const hits = attempts.filter(d => d.doubleTarget ? (d.doubleTarget === 'bull' ? d.zone === 'bull' : d.zone === 'double' && String(d.number) === d.doubleTarget) : finish(d)).length;
 const pressure = logs.filter(d => canFinishInOne(d.remainingBefore));
 const pressureHits = pressure.filter(finish).length;
 const cells = new Map();
 for (const d of logs) {
  if (!d.zone || d.zone === 'miss') continue;
  let zone = d.zone;
  if (zone === 'single') {
   const radius = d.point && Math.hypot(d.point.x, d.point.y) / .708 * 700;
   zone = radius == null ? 'single' : radius < 290 ? 'inner' : 'outer';
  }
  const key = zone + ':' + (d.number ?? 'bull');
  cells.set(key, (cells.get(key) || 0) + 1);
 }
 const rounds = new Map();
 for (const game of games) for (const d of (game.dartLog || []).filter(item => item.player === name)) {
  const key = `${game.id}:${d.round}`;
  rounds.set(key, [...(rounds.get(key) || []), d]);
 }
 const turnScores = [...rounds.values()].map(group => group.some(d => d.bust) ? 0 : group.reduce((sum,d) => sum + d.score, 0));
 const mean = turnScores.length ? turnScores.reduce((a,b)=>a+b,0)/turnScores.length : null;
 const consistency = mean === null ? null : Math.sqrt(turnScores.reduce((sum,value)=>sum+(value-mean)**2,0)/turnScores.length);
 const zones = ['single','double','triple','bull','outerbull','miss'].map(zone => ({zone,count:logs.filter(d=>d.zone===zone).length}));
 const sectorScores = new Map();
 for (const d of logs) if (d.number && ['single','double','triple'].includes(d.zone)) {
  const key=String(d.number), item=sectorScores.get(key)||{score:0,throws:0};
  item.score+=d.score;item.throws++;sectorScores.set(key,item);
 }
 const focus=[...sectorScores].map(([number,item])=>({number,average:item.score/item.throws,throws:item.throws})).filter(item=>item.throws>=2).sort((a,b)=>a.average-b.average).slice(0,3);
 return { games, logs, trend, attempts:attempts.length, hits, pressure:pressure.length, pressureHits, cells, zones, turnScores, mean, consistency, focus };
}

function polar(radius, angle) {return [radius * Math.sin(angle), -radius * Math.cos(angle)]}
function wedge(inner, outer, index) {
 const a = (index - .5) * Math.PI / 10, b = (index + .5) * Math.PI / 10;
 const p = polar(outer,a), q = polar(outer,b), r = polar(inner,b), s = polar(inner,a);
 return 'M ' + p.join(' ') + ' A ' + outer + ' ' + outer + ' 0 0 1 ' + q.join(' ') + ' L ' + r.join(' ') + ' A ' + inner + ' ' + inner + ' 0 0 0 ' + s.join(' ') + ' Z';
}
function Heatmap({data}) {
 const regions = [];
 for (const [i,n] of NUMBERS.entries()) for (const [zone,inner,outer] of [['inner',48,290],['triple',290,317],['outer',317,478],['double',478,505]]) {
  regions.push({key:zone+':'+n, path:wedge(inner,outer,i)});
 }
 regions.push({key:'outerbull:bull',radius:48},{key:'bull:bull',radius:21});
 // Older logs may identify the number without a point to distinguish the two singles.
 const counts = data.cells;
 const count = key => (counts.get(key) || 0);
 const max = Math.max(0, ...regions.map(r => count(r.key)), ...counts.values());
 const total = [...counts.values()].reduce((a,b) => a+b,0);
 const color = key => {const v=count(key);return v ? 'hsl(' + (75 - 75*v/max) + ' 85% ' + (48 + 8*v/max) + '%)' : '#30382c'};
 return <section className="advanced-panel insight-panel"><div className="setup-section-title">MAPPA DEI COLPI <span>{total} COLPI</span></div>
 {total ? <><svg className="heat-board" viewBox="-555 -555 1110 1110" role="img" aria-label="Mappa della frequenza dei colpi per settore">
 {regions.map(r => r.path ? <path key={r.key} d={r.path} fill={color(r.key)} stroke="#111610" strokeWidth="3"><title>{r.key + ' · ' + count(r.key)}</title></path> : <circle key={r.key} r={r.radius} fill={color(r.key)} stroke="#111610" strokeWidth="3"><title>{r.key + ' · ' + count(r.key)}</title></circle>)}
 {NUMBERS.map((n,i) => {const p=polar(535,i*Math.PI/10);return <text key={n} x={p[0]} y={p[1]} textAnchor="middle" dominantBaseline="central" fill="#dce1d4" fontSize="30">{n}</text>})}
 </svg><div className="heat-legend"><span>Raro</span><i/><span>Frequente</span></div>
 { [...counts.keys()].some(k=>k.startsWith('single:')) && <small className="stats-footnote">Alcuni singoli storici non hanno coordinate precise e non sono visibili sulla mappa.</small> }</> : <p className="history-empty">Nessun colpo con settore registrato.</p>}
 </section>;
}
function FormChart({trend}) {
 const valid=trend.filter(t=>t.average!==null);
 const max=Math.max(60,Math.ceil(Math.max(0,...valid.map(t=>t.average))/20)*20);
 const x=i=>36+i*264/Math.max(1,trend.length-1), y=v=>145-v/max*120;
 return <section className="advanced-panel insight-panel"><div className="setup-section-title">FORMA RECENTE <span>ULTIME 10</span></div>
 {valid.length ? <><svg className="form-line" viewBox="0 0 320 178" role="img" aria-label="Media a tre freccette nelle ultime dieci partite">
 {[0,.5,1].map(t=><g key={t}><line x1="36" x2="300" y1={y(t*max)} y2={y(t*max)} stroke="#42483d" strokeDasharray="3 4"/><text x="29" y={y(t*max)+4} textAnchor="end" fill="#a5ad9e" fontSize="11">{Math.round(t*max)}</text></g>)}
 {trend.map((t,i)=><g key={t.id||i}>{i>0&&t.average!==null&&trend[i-1].average!==null&&<line x1={x(i-1)} y1={y(trend[i-1].average)} x2={x(i)} y2={y(t.average)} stroke="#d4fc78" strokeWidth="3"/>}{t.average!==null&&<><circle cx={x(i)} cy={y(t.average)} r="4" fill="#d4fc78"/><text x={x(i)} y={y(t.average)-9} textAnchor="middle" fill="#d4fc78" fontSize="10">{t.average}</text></>}<text x={x(i)} y="166" fill="#a5ad9e" textAnchor="middle" fontSize="10">{i+1}</text></g>)}
 </svg><small className="stats-footnote">Media per 3 freccette, dalla partita più vecchia alla più recente. I vuoti indicano dati mancanti.</small></> : <p className="history-empty">Servono partite con lanci registrati.</p>}
 </section>;
}
export function PlayerInsights({history,name}) {
 const [mode,setMode]=useState('all');
 const filtered=useMemo(()=>mode==='all'?history:history.filter(m=>String(m.mode)===mode),[history,mode]);
 const d=useMemo(()=>playerInsights(filtered,name),[filtered,name]);
 return <><label className="stats-mode-filter">Modalità<select value={mode} onChange={event=>setMode(event.target.value)}><option value="all">Tutte le modalità</option><option value="301">301 · Doppio out</option><option value="501">501 · Doppio out</option></select></label><div className="insights-grid"><Heatmap data={d}/><FormChart trend={d.trend}/>
 <section className="advanced-panel insight-panel"><div className="setup-section-title">MEDIA E COSTANZA <span>{d.turnScores.length} TURNI</span></div><div className="insight-number">{d.mean===null?'—':d.mean.toFixed(1)}</div><p>Media punti per turno da 3 freccette</p><div className="advanced-inline"><span>Variazione tipica tra turni</span><b>{d.consistency===null?'—':'±'+d.consistency.toFixed(1)}</b></div><small className="stats-footnote">Una variazione più bassa indica turni più regolari. I turni in bust valgono zero.</small></section>
 <section className="advanced-panel insight-panel"><div className="setup-section-title">RISULTATI PER ZONA <span>{d.logs.length} LANCI</span></div>{d.logs.length?<div className="zone-stats-list">{d.zones.map(item=><div key={item.zone}><span>{({single:'Singolo',double:'Doppio',triple:'Triplo',bull:'Bull',outerbull:'Bull esterno',miss:'Fuori'})[item.zone]}</span><b>{item.count}</b><i><span style={{width:(item.count/d.logs.length*100)+'%'}}/></i><small>{percent(item.count,d.logs.length)}</small></div>)}</div>:<p className="history-empty">Nessun lancio registrato.</p>}</section>
 <section className="advanced-panel insight-panel"><div className="setup-section-title">ZONE DA ALLENARE <span>SETTORI MENO EFFICACI</span></div>{d.focus.length?<><p>Media punti per freccetta nei settori con almeno 2 lanci:</p><div className="focus-zones">{d.focus.map(item=><span key={item.number}><b>{item.number}</b><small>{item.average.toFixed(1)} pt · {item.throws} lanci</small></span>)}</div><small className="stats-footnote">Indicazione basata sui risultati registrati, non sugli obiettivi dichiarati.</small></>:<p className="history-empty">Servono almeno 2 lanci sullo stesso settore per suggerire un allenamento.</p>}</section>
 <section className="advanced-panel insight-panel"><div className="setup-section-title">PRECISIONE SUI DOPPI <span>OBIETTIVO DICHIARATO</span></div><div className="insight-number">{percent(d.hits,d.attempts)}</div><p>{d.hits} doppi centrati su {d.attempts} tentativi registrati</p><small className="stats-footnote">Disponibile per i lanci storici con doppio mirato registrato. Per i nuovi lanci la precisione sul doppio mirato non è rilevabile. Le opportunità di chiusura restano visibili nel pannello sotto pressione.</small></section>
 <section className="advanced-panel insight-panel"><div className="setup-section-title">SOTTO PRESSIONE <span>CHIUSURA A 1 DARTO</span></div><div className="insight-number">{percent(d.pressureHits,d.pressure)}</div><p>{d.pressureHits} chiusure su {d.pressure} opportunità</p><small className="stats-footnote">Ogni lancio con una chiusura possibile in una freccetta conta come opportunità.</small></section></div></>;
}
export function PlayerComparison({history,names}) {
 const [left,setLeft]=useState(names[0]||''),[right,setRight]=useState(names[1]||'');
 const [mode,setMode]=useState('all');
 const scopedHistory=mode==='all'?history:history.filter(m=>String(m.mode)===mode);
 const metrics=name=>{
  const d=playerInsights(scopedHistory,name), rounds=[];
  for(const m of d.games){const groups=new Map();for(const t of (m.dartLog||[]).filter(t=>t.player===name))groups.set(t.round,[...(groups.get(t.round)||[]),t]);rounds.push(...groups.values())}
  const points=rounds.reduce((s,g)=>s+(g.some(t=>t.bust)?0:g.reduce((v,t)=>v+t.score,0)),0);
  return [{label:'Media / 3',value:d.logs.length?points/d.logs.length*3:null,max:180},{label:'Doppi',value:d.attempts?d.hits/d.attempts*100:null,max:100,unit:'%'},{label:'Chiusure sotto pressione',value:d.pressure?d.pressureHits/d.pressure*100:null,max:100,unit:'%'},{label:'Vittorie',value:d.games.length?d.games.filter(m=>m.winners?.includes(name)||m.winner===name).length/d.games.length*100:null,max:100,unit:'%'}];
 };
 if(names.length<2)return null;
 const a=names.includes(left)?left:names[0],candidate=names.includes(right)?right:names.find(n=>n!==a),b=candidate===a?names.find(n=>n!==a):candidate;
 const am=metrics(a),bm=metrics(b);
 const format=value=>value.value===null?'—':(value.unit?Math.round(value.value):value.value.toFixed(1))+(value.unit||'');
 return <section className="stats-comparison-panel" aria-label="Confronto diretto fra giocatori">
  <div className="stats-comparison-head"><div><div className="setup-section-title">CONFRONTO GIOCATORI <span>TESTA A TESTA</span></div><p>Scegli due profili per confrontare i loro risultati.</p></div><div className="stats-compare-players"><label><small>GIOCATORE 1</small><select value={a} onChange={e=>{setLeft(e.target.value);if(e.target.value===b)setRight(a)}}>{names.map(n=><option key={n}>{n}</option>)}</select></label><label><small>GIOCATORE 2</small><select value={b} onChange={e=>{setRight(e.target.value);if(e.target.value===a)setLeft(b)}}>{names.map(n=><option key={n}>{n}</option>)}</select></label></div></div>
  <div className="stats-mode-filter"><label>Modalità<select value={mode} onChange={event=>setMode(event.target.value)}><option value="all">Tutte le modalità</option><option value="301">301 · Doppio out</option><option value="501">501 · Doppio out</option></select></label></div>
  <div className="stats-compare-legend" aria-label="Legenda giocatori"><span><i aria-hidden="true"/>{a}</span><span><i aria-hidden="true"/>{b}</span></div>
  <div className="stats-comparison-grid">{am.map((m,i)=>{const other=bm[i],leader=m.value===null||other.value===null?'DATI INSUFFICIENTI':m.value===other.value?'PARI':`AVANTI · ${m.value>other.value?a:b}`;return <article className="stats-compare-metric" key={m.label}>
   <div className="stats-compare-metric-head"><span>{m.label}</span><small>{leader}</small></div>
   <div className="stats-compare-values">{[m,other].map((value,j)=><b key={j} className={j?'is-second':''}>{format(value)}</b>)}</div>
   <div className="stats-compare-bars" aria-hidden="true">{[m,other].map((value,j)=><i key={j} className={j?'is-second':''}><span style={{width:(value.value===null?0:Math.min(100,value.value/value.max*100))+'%'}}/></i>)}</div>
  </article>})}</div>
 </section>;
}
