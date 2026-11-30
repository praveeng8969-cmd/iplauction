import { playerAt, roleGroup, roster } from './game.js';

import { marketValues } from './market-values.js';

const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
const scale = (value,low,high) => clamp((value - low) / (high - low),0,1);
const playerKey = name => name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');

export function iplMarketPrice(player) {
  return marketValues[playerKey(player[0])] ?? null;
}

function performanceRating(player) {
  if (!player[6]) return 5;
  const [matches,runs,balls,outs,wickets,legal,conceded] = player[6];
  // Small samples start near the role baseline and earn more weight with playing time.
  const battingImpact = .4 * scale(runs / Math.max(outs,1),12,48)
    + .35 * scale(100 * runs / Math.max(balls,1),95,175)
    + .25 * scale(runs / Math.max(matches,1),5,42);
  const bowlingImpact = .45 * scale(24 * wickets / Math.max(legal,1),.35,1.65)
    + .4 * scale(6 * conceded / Math.max(legal,1),11.5,6.8)
    + .15 * scale(legal / Math.max(matches,1),4,21);
  const batting = 4.5 + Math.min(1,balls / 650) * (2 + 7 * battingImpact - 4.5);
  const bowling = 4.5 + Math.min(1,legal / 500) * (2 + 7 * bowlingImpact - 4.5);

  switch (roleGroup(player[2])) {
    case 'bowler': return bowling;
    case 'all-rounder': {
      const volume = Math.min(balls,legal);
      const secondSkill = scale(Math.min(batting,bowling),4.5,8) * scale(volume,0,250);
      return Math.max(batting,bowling) + secondSkill;
    }
    default: return batting;
  }
}

export function playerRating(player) {
  const price = iplMarketPrice(player) ?? player[3];
  // Log scaling reflects market demand without giving record fees outsize influence.
  const market = 2 + 8 * scale(Math.log(price),Math.log(30),Math.log(2000));
  return .85 * performanceRating(player) + .15 * market;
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
    const value = performanceRating(player) / Math.sqrt(entry.price / 100);
    const result = {...entry,player,value};
    if (!highest || entry.price > highest.price) highest = result;
    if (player[6] && (!best || value > best.value)) best = result;
  }
  if (room.lead && room.status !== 'finished' && (!highest || room.price > highest.price)) {
    highest = {team:room.lead,price:room.price,player:playerAt(room),live:true};
  }
  return {highest,best};
}
