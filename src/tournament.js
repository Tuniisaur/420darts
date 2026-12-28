// A round is resolved only when both feeder matches have finished.
export function resolveBracket(rounds) {
 const next=rounds.map(round=>round.map(match=>({...match})));
 for(let r=0;r<next.length;r++){
  for(let i=0;i<next[r].length;i++){
   const match=next[r][i];
   if(r){
    const left=next[r-1][i*2],right=next[r-1][i*2+1];
    match.a=left?.done?left.winner:null;
    match.b=right?.done?right.winner:null;
    if(!left?.done||!right?.done)continue;
   }
   if(!match.done&&(!match.a||!match.b)){
    match.done=true;match.winner=match.a||match.b||null;match.bye=true;
   }
  }
 }
 return next;
}

export function createTournament({id,name,mode,players,random=Math.random}) {
 if(players.length<2||new Set(players).size!==players.length)throw new Error('Servono almeno due giocatori diversi.');
 const shuffled=[...players];
 for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]}
 let size=2,seeds=[1,2];
 while(size<players.length){size*=2;seeds=seeds.flatMap(seed=>[seed,size+1-seed])}
 const rounds=[];
 for(let count=size/2,r=0;count>=1;count/=2,r++){
  rounds.push(Array.from({length:count},(_,i)=>({id:`${r}-${i}`,a:r?null:shuffled[seeds[i*2]-1]||null,b:r?null:shuffled[seeds[i*2+1]-1]||null,winner:null,done:false})));
 }
 return {id,name:name.trim()||'Torneo',mode,players:shuffled,createdAt:new Date().toISOString(),rounds:resolveBracket(rounds)};
}

export function recordTournamentWinner(tournament,matchId,winner){
 const rounds=tournament.rounds.map(round=>round.map(match=>{
  if(match.id!==matchId||match.done||![match.a,match.b].includes(winner)||!match.a||!match.b)return match;
  return {...match,done:true,winner};
 }));
 return {...tournament,rounds:resolveBracket(rounds)};
}

export function renameTournamentPlayer(tournament,oldName,name){
 const rename=value=>value===oldName?name:value;
 return {...tournament,players:tournament.players.map(rename),rounds:tournament.rounds.map(round=>round.map(m=>({...m,a:rename(m.a),b:rename(m.b),winner:rename(m.winner)})))};
}

export function updateTournament(tournament,{name,players,random=Math.random}){
 const nextName=(name??tournament.name).trim()||'Torneo';
 const nextPlayers=players??tournament.players;
 if(nextPlayers.length<2||new Set(nextPlayers).size!==nextPlayers.length)throw new Error('Servono almeno due giocatori diversi.');
 const prevSet=new Set(tournament.players);
 const playersChanged=nextPlayers.length!==prevSet.size||nextPlayers.some(player=>!prevSet.has(player));
 if(!playersChanged)return {...tournament,name:nextName};
 const rebuilt=createTournament({id:tournament.id,name:nextName,mode:tournament.mode,players:nextPlayers,random});
 return {...rebuilt,createdAt:tournament.createdAt||rebuilt.createdAt};
}
