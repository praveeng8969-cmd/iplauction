import { playerAt, roleGroup, roster } from './game.js';

const clamp = (value,min,max) => Math.max(min,Math.min(max,value));

export function playerRating(player) {
  const stats = player[6];
  if (!stats) return 5;
  const [matches,runs,balls,outs,wickets,legal,conceded] = stats;
  const batting = 5 + Math.min(1,balls/200) * clamp(
    (runs / Math.max(outs,1) - 25) / 11 + (100 * runs / Math.max(balls,1) - 130) / 25 + (runs/matches - 15) / 14,
    -3,5
  );
  const bowling = 5 + Math.min(1,legal/180) * clamp(
    (wickets * 24 / Math.max(legal,1) - 0.95) * 3 + (9 - conceded * 6 / Math.max(legal,1)) * 1.3,
    -3,5
  );
  switch (roleGroup(player[2])) {
    case 'bowler': return bowling;
    case 'all-rounder': return .55 * Math.max(batting,bowling) + .45 * Math.min(batting,bowling);
    default: return batting;
  }
}

export function statSummary(player) {
  const stats = player[6];
  if (!stats) return 'No matched IPL stats';
  const [matches,runs,balls,,wickets,legal,conceded] = stats;
  const performance = [];
  if (balls) performance.push(runs + ' runs · SR ' + (100*runs/balls).toFixed(1));
  if (legal) performance.push(wickets + ' wkts · Econ ' + (6*conceded/legal).toFixed(1));
  return [matches + (matches === 1 ? ' match' : ' matches'),...performance].join(' · ');
}

function evaluate(entries) {
  let keepers=0, batting=0, bowling=0, overseas=0, performance=0, rated=0;
  for (const {player,rating} of entries) {
    const role = roleGroup(player[2]);
    if (role === 'keeper') keepers++;
    if (role !== 'bowler') batting++;
    if (role === 'bowler' || role === 'all-rounder') bowling++;
    if (player[1] !== 'India') overseas++;
    if (player[6]) rated++;
    performance += rating;
  }
  const notes = [];
  if (entries.length < 11) notes.push('Select 11 players');
  if (!keepers) notes.push('Add a wicketkeeper');
  if (batting < 4) notes.push('Need 4 batting options');
  if (bowling < 5) notes.push('Need 5 bowling options');
  if (overseas > 4) notes.push('Maximum 4 overseas players');
  const balance = Number(keepers > 0) + Math.min(batting / 4,1) + Math.min(bowling / 5,1) +
    Math.max(0,1 - Math.max(overseas-4,0) / 2);
  return {entries,overseas,rated,notes,valid:!notes.length,
    score:(performance * .8 + balance * .5 * entries.length) / 11};
}

export function bestXI(room,team) {
  const pool = roster(room,team).map(entry => {
    const player = playerAt(room,entry.lot);
    return {...entry,player,rating:playerRating(player)};
  });
  let best;
  const size = Math.min(pool.length,11);
  function choose(index,chosen) {
    if (chosen.length === size) {
      const result = evaluate(chosen);
      if (!best || (result.valid && !best.valid) || (result.valid === best.valid && result.score > best.score)) best = result;
      return;
    }
    for (let i=index;i<=pool.length-(size-chosen.length);i++) choose(i+1,[...chosen,pool[i]]);
  }
  choose(0,[]);
  return best;
}

export function auctionHighlights(room) {
  let highest = null;
  let best = null;
  for (const entry of room.results) {
    if (!entry.team) continue;
    const player = playerAt(room,entry.lot);
    const value = playerRating(player) / Math.sqrt(entry.price / 100);
    const result = {...entry,player,value};
    if (!highest || entry.price > highest.price) highest = result;
    if (player[6] && (!best || value > best.value)) best = result;
  }
  if (room.lead && room.status !== 'finished' && (!highest || room.price > highest.price)) {
    highest = {team:room.lead,price:room.price,player:playerAt(room),live:true};
  }
  return {highest,best};
}
