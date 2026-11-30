import { playerAt, playerCategory, roleGroup, roster, teams } from './game.js';

import { marketValues } from './market-values.js';

const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
const scale = (value,low,high) => clamp((value - low) / (high - low),0,1);
const playerKey = name => name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');

export function iplMarketPrice(player) {
  return marketValues[playerKey(player[0])] ?? null;
}

function skills(player) {
  if (!player[6]) return {batting:5,bowling:5,opening:5,middleOrder:5,secondSkill:0};
  const [matches,runs,balls,outs,wickets,legal,conceded] = player[6];
  // Small samples start near the role baseline and earn more weight with playing time.
  const average = scale(runs / Math.max(outs,1),12,48);
  const strikeRate = scale(100 * runs / Math.max(balls,1),95,175);
  const production = scale(runs / Math.max(matches,1),5,42);
  const battingImpact = .4 * average + .35 * strikeRate + .25 * production;
  const bowlingImpact = .45 * scale(24 * wickets / Math.max(legal,1),.35,1.65)
    + .4 * scale(6 * conceded / Math.max(legal,1),11.5,6.8)
    + .15 * scale(legal / Math.max(matches,1),4,21);
  const batScore = impact => 4.5 + Math.min(1,balls / 650) * (2 + 7 * impact - 4.5);
  const batting = batScore(battingImpact);
  const opening = batScore(.4 * average + .2 * strikeRate + .4 * production);
  const middleOrder = batScore(.35 * average + .5 * strikeRate + .15 * production);
  const bowling = 4.5 + Math.min(1,legal / 500) * (2 + 7 * bowlingImpact - 4.5);

  const secondSkill = scale(Math.min(batting,bowling),4.5,8) * scale(Math.min(balls,legal),0,250);
  return {batting,bowling,opening,middleOrder,secondSkill};
}

function performanceRating(player, {batting,bowling,secondSkill} = skills(player)) {
  switch (roleGroup(player[2])) {
    case 'bowler': return bowling;
    case 'all-rounder': return Math.max(batting,bowling) + secondSkill;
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

// Marquee and common all-rounder listings may omit a bowling style.
const pace = new Set(['Jasprit Bumrah','Hardik Pandya','Shivam Dube','Mitchell Marsh','Marcus Stoinis',
  'Sam Curran','Romario Shepherd','Corbin Bosch','Marco Jansen','Azmatullah Omarzai','Jason Holder',
  'Jamie Overton','Nitish Kumar Reddy','Venkatesh Iyer','Ramandeep Singh']);
const spin = new Set(['Rashid Khan','Ravindra Jadeja','Axar Patel','Washington Sundar','Sunil Narine',
  'Abhishek Sharma','Liam Livingstone','Krunal Pandya','Shahbaz Ahmed','Riyan Parag','Shahrukh Khan',
  'Will Jacks','Mitchell Santner','Kamindu Mendis','Matthew Short','Anukul Roy','Harpreet Brar','Glenn Maxwell']);

function bowlingStyle(player) {
  const category = (playerCategory(player) + ' ' + player[2]).toLowerCase();
  if (category.includes('fast') || pace.has(player[0])) return 'pace';
  if (category.includes('spin') || spin.has(player[0])) return 'spin';
  return '';
}

function evaluate(entries) {
  const batting = entries.filter(entry => entry.role !== 'bowler').sort((a,b) => b.opening-a.opening);
  const bowling = entries.filter(entry => entry.role === 'bowler' || entry.role === 'all-rounder')
    .sort((a,b) => b.bowling-a.bowling);
  const keeper = batting.filter(entry => entry.role === 'keeper').sort((a,b) => b.batting-a.batting)[0];
  const overseas = entries.filter(({player}) => player[1] !== 'India').length;
  const performance = entries.reduce((sum,entry) => sum + entry.performance,0) * .6 / 11;
  const notes = [];
  if (entries.length < 11) notes.push('Needs ' + (11-entries.length) + ' more to field an XI');
  if (!keeper) notes.push('No wicketkeeper');
  if (bowling.length < 5) notes.push('Needs at least five bowling options');
  if (batting.length < 4) notes.push('Needs at least four batting options');
  if (overseas > 4) notes.push('Exceeds four overseas players');

  const top = batting.slice(0,3);
  const remainingBatters = batting.slice(3).sort((a,b) => b.middleOrder-a.middleOrder);
  const middle = remainingBatters.slice(0,3);
  const depth = remainingBatters.slice(3,5);
  const attack = bowling.slice(0,5);
  const styles = new Set(attack.map(entry => entry.style).filter(Boolean));
  const strength = (group,stat,size) => group.reduce((sum,entry) => sum + entry[stat],0) / (size * 10);
  // Component maxima add up to four, keeping the public 60/40 split exact.
  const compositionParts = [
    ['Wicketkeeper',keeper ? .4 : 0,.4],
    ['Top order',.8 * strength(top,'opening',3),.8],
    ['Middle order',.6 * strength(middle,'middleOrder',3),.6],
    ['Batting depth',.4 * strength(depth,'batting',2),.4],
    ['Five bowling options',1.2 * strength(attack,'bowling',5),1.2],
    ['Pace and spin',.2 * styles.size,.4],
    ['Overseas limit',overseas <= 4 && entries.length === 11 ? .2 : 0,.2]
  ];
  const composition = compositionParts.reduce((sum,[,points]) => sum+points,0);
  const order = [...top,...middle,...depth];
  const positions = [...order,...entries.filter(entry => !order.includes(entry))
    .sort((a,b) => b.batting-a.batting)];
  return {entries:positions,attack,keeper,overseas,notes,valid:!notes.length,
    performance,composition,compositionParts,score:performance+composition};
}

export function bestXI(room,team) {
  const pool = roster(room,team).map(entry => {
    const player = playerAt(room,entry.lot);
    const stats = skills(player);
    return {...entry,player,role:roleGroup(player[2]),style:bowlingStyle(player),...stats,
      performance:performanceRating(player,stats)};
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

export function finalStandings(room) {
  if (room.status !== 'finished') return [];
  const ids = room.mode === 'online' ? Object.keys(room.seats) : teams.map(([id]) => id);
  let rank = 0;
  return ids.map(id => ({id,...bestXI(room,id)}))
    .sort((a,b) => Number(b.valid)-Number(a.valid) || b.score-a.score ||
      b.composition-a.composition || a.id.localeCompare(b.id))
    .map(result => ({...result,rank:result.valid ? ++rank : null}));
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
