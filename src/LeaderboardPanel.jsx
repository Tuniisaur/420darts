import { useMemo, useState } from 'react';

const K = 32;
const START_RATING = 1000;
const expectedScore = (a, b) => 1 / (1 + 10 ** ((b - a) / 400));

function getTeams(match) {
  const players = [...new Set((match.players || []).filter(name => typeof name === 'string' && name.trim()))];
  if (match.teamMode && Array.isArray(match.teams) && match.teams.length > 1) {
    const roster = new Set(players);
    const assigned = new Set();
    const teams = match.teams.map(team => [...new Set((team.players || []).filter(name => roster.has(name) && !assigned.has(name) && (assigned.add(name), true)))])
      .filter(team => team.length);
    const unassigned = players.filter(name => !assigned.has(name));
    if (unassigned.length) teams.push(...unassigned.map(name => [name]));
    return teams;
  }
  return players.map(name => [name]);
}

function getWinnerTeams(match, teams) {
  const winners = new Set([...(match.winners || []), ...(match.winner ? [match.winner] : [])]);
  if (match.winnerTeam) {
    const winnerTeam = (match.teams || []).find(team => team.name === match.winnerTeam);
    for (const name of winnerTeam?.players || []) winners.add(name);
  }
  return teams.map(team => team.some(name => winners.has(name)));
}

function matchesFilter(match, filter) {
  if (filter === 'all') return true;
  const [mode, type] = filter.split('-');
  return String(match.mode) === mode && Boolean(match.teamMode) === (type === 'team');
}

export function calculateElo(history, filter = 'all') {
  const matches = [...history]
    .filter(match => matchesFilter(match, filter) && Array.isArray(match.players) && match.players.length > 1)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const ratings = new Map();
  const played = new Map();
  const ratingOf = name => ratings.get(name) ?? START_RATING;

  for (const match of matches) {
    if (!Number.isFinite(new Date(match.date).getTime())) continue;
    const teams = getTeams(match);
    if (teams.length < 2) continue;
    const winners = getWinnerTeams(match, teams);
    if (!winners.some(Boolean) || winners.every(Boolean)) continue;

    // Calculate every pair from the pre-match ratings, then apply updates together.
    // Team delta is divided among teammates so each matchup remains zero-sum even
    // when the two teams have different roster sizes.
    const changes = new Map(teams.flatMap(team => team.map(name => [name, 0])));
    for (let i = 0; i < teams.length; i++) {
      for (let j = i + 1; j < teams.length; j++) {
        const aRating = teams[i].reduce((sum, name) => sum + ratingOf(name), 0) / teams[i].length;
        const bRating = teams[j].reduce((sum, name) => sum + ratingOf(name), 0) / teams[j].length;
        const actual = winners[i] === winners[j] ? 0.5 : winners[i] ? 1 : 0;
        const teamDelta = K * (actual - expectedScore(aRating, bRating));
        const aPlayerDelta = teamDelta / teams[i].length;
        const bPlayerDelta = -teamDelta / teams[j].length;
        for (const name of teams[i]) changes.set(name, changes.get(name) + aPlayerDelta);
        for (const name of teams[j]) changes.set(name, changes.get(name) + bPlayerDelta);
      }
    }
    for (const [name, change] of changes) {
      ratings.set(name, ratingOf(name) + change);
      played.set(name, (played.get(name) || 0) + 1);
    }
  }

  return [...ratings].map(([name, value]) => ({ name, rating: Math.round(value), played: played.get(name) || 0 }))
    .sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
}

export default function LeaderboardPanel({ history, names }) {
  const [filter, setFilter] = useState('all');
  const rows = useMemo(() => calculateElo(history, filter), [history, filter]);
  const known = new Map(rows.map(row => [row.name, row]));
  const available = names.map(name => known.get(name) || ({ name, rating: START_RATING, played: 0 }))
    .sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
  return <section className="elo-panel" aria-label="Classifica Elo">
    <header className="elo-heading"><div><span>RATING DINAMICO</span><h2>Classifica Elo</h2><p>Il rating considera il risultato e il livello degli avversari.</p></div><label>Formato<select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">Tutti i formati</option><option value="301-solo">301 · Individuale</option><option value="301-team">301 · Squadre</option><option value="501-solo">501 · Individuale</option><option value="501-team">501 · Squadre</option></select></label></header>
    {available.length ? <ol className="elo-list">{available.map((row, index) => <li key={row.name}><b className="elo-rank">{String(index + 1).padStart(2, '0')}</b><div className="elo-player"><strong>{row.name}</strong><small>{row.played} {row.played === 1 ? 'partita conteggiata' : 'partite conteggiate'}</small></div><b className="elo-rating">{row.rating}</b><span className="elo-delta">ELO</span></li>)}</ol> : <p className="elo-empty">La classifica si popola con le partite completate che hanno un vincitore registrato.</p>}
    <small className="elo-note">Rating iniziale 1000 · K=32 · calcolato in ordine cronologico dallo storico di questa stanza.</small>
  </section>;
}
