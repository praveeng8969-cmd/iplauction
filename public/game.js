import { auctionPlayers } from './players.js';
import { experiencedPlayers } from './experienced.js';
import { customPlayers } from './custom-players.js';

export const teams = [
  ['CHE','Chennai Super Kings','#f6c54d'], ['MUM','Mumbai Indians','#65a9ff'],
  ['BLR','Royal Challengers Bengaluru','#f6757f'], ['KOL','Kolkata Knight Riders','#b192ff'],
  ['HYD','Sunrisers Hyderabad','#ff9a62'], ['DEL','Delhi Capitals','#579afb'],
  ['PUN','Punjab Kings','#ff7885'], ['RAJ','Rajasthan Royals','#f3a0d5'],
  ['GUJ','Gujarat Titans','#d8b888'], ['LUC','Lucknow Super Giants','#81d5ff']
];

const legacyPlayers = [
  ['Arjun Mehra','India','All-rounder',200,'AM','Marquee'],
  ['Liam Cartwright','England','Fast bowler',200,'LC','Marquee'],
  ['Kabir Rao','India','Wicketkeeper',150,'KR','Marquee'],
  ['Zane Jacobs','South Africa','Opening batter',200,'ZJ','Marquee'],
  ['Siddharth Nair','India','Spin bowler',150,'SN','Marquee'],
  ['James Holloway','Australia','All-rounder',200,'JH','Marquee'],
  ['Aditya Desai','India','Opening batter',100,'AD','Capped'],
  ['Noah Fraser','New Zealand','Fast bowler',100,'NF','Capped'],
  ['Ishan Verma','India','Middle-order batter',100,'IV','Capped'],
  ['Dilan Perera','Sri Lanka','Spin bowler',100,'DP','Capped'],
  ['Aaron Brooks','West Indies','Power hitter',150,'AB','Capped'],
  ['Vikram Pillai','India','Fast bowler',75,'VP','Capped'],
  ['Tanmay Sethi','India','All-rounder',50,'TS','Emerging'],
  ['Dinesh Reddy','India','Wicketkeeper',30,'DR','Emerging'],
  ['Yash Tiwari','India','Fast bowler',30,'YT','Emerging'],
  ['Aniket Joshi','India','Opening batter',50,'AJ','Emerging'],
  ['Rohan Kulkarni','India','Spin bowler',30,'RK','Emerging'],
  ['Samarth Bhat','India','All-rounder',50,'SB','Emerging']
];

export const duration = 10000;
export const soldRevealDuration = 1500;
export const purse = 12000;
export const maxSquad = 13;
export const players = customPlayers;
export const currentPool = 'ipl-custom-v1';
export const categoryNames = {
  MARQ:'Marquee', BAT:'Batter', WK:'Wicketkeeper', AR:'All-rounder', FAST:'Fast bowler', SPIN:'Spinner',
  UBAT:'Uncapped batter', UAR:'Uncapped all-rounder', UWK:'Uncapped wicketkeeper',
  UFAST:'Uncapped fast bowler', USPIN:'Uncapped spinner'
};
export const playerCategory = player => categoryNames[player?.[7]] ?? player?.[2] ?? '';
export const orderedPool = room => [currentPool,'ipl-experienced-v1'].includes(room.pool);
export const poolFor = room => room.pool === currentPool ? customPlayers : room.pool === 'ipl-experienced-v1' ? experiencedPlayers : room.pool === 'ipl-2026' ? auctionPlayers : legacyPlayers;
export const lotCount = room => poolFor(room).length;
export const varietyBonus = 500;
export const lotSet = (room,lot,player) => room.pool === currentPool
  ? 'Set ' + String(Math.floor(lot / 25) + 1).padStart(2,'0')
  : player?.[5];
export function playerAt(room,lot=room.lot) {
  if (room.catalog) return room.catalog[lot];
  return poolFor(room)[room.order?.[lot] ?? lot];
}
export const lotBase = room => playerAt(room)?.[3] ?? room.base;
export const lotDuration = room => (room.settings?.seconds ?? duration / 1000) * 1000;
export const squadLimit = () => maxSquad;
export const mysteryLot = (room, lot = room.lot) => Boolean(!orderedPool(room) && room.settings?.mystery && [4, 9, 14].includes(lot));

export function roleGroup(label) {
  if (label.toLowerCase().includes('bowler')) return 'bowler';
  if (label.toLowerCase().includes('keeper')) return 'keeper';
  return label === 'All-rounder' ? 'all-rounder' : 'batter';
}

export function earnedBonus(room, team) {
  if (!room.settings?.bonus) return 0;
  const roles = new Set(roster(room,team).map(({lot}) => roleGroup(playerAt(room,lot)[2])));
  return roles.size >= 3 ? varietyBonus : 0;
}
export const format = amount => amount >= 100 ? '₹' + (amount / 100).toFixed(2) + ' Cr' : '₹' + amount + ' L';

export function addEvent(room, event) {
  room.events.unshift({...event, n: ++room.eventId});
  room.events.length = Math.min(room.events.length, 80);
}

function shuffleLots(pool) {
  const order = pool.map((_,index) => index);
  for (let i=order.length-1;i>0;i--) {
    const j = Math.floor(Math.random() * (i+1));
    [order[i],order[j]] = [order[j],order[i]];
  }
  return order;
}

// Stable sorting keeps the random order inside each source set.
export function restoreSetOrder(room) {
  if (room.pool !== currentPool || !room.order) return;
  const pool = poolFor(room);
  room.order.sort((a,b) => pool[a][5].localeCompare(pool[b][5]));
}

export function makeRoom(code, mode, team, name, now) {
  const room = {code, mode, pool:currentPool, status:'waiting', lot:0, deadline:null, nextAt:null, lead:null, price:0,
    seats:{[team]:name}, host:team, events:[], eventId:0, results:[], raised:[]};
  room.order = shuffleLots(poolFor(room));
  restoreSetOrder(room);
  addEvent(room,{kind:'room'});
  if (mode === 'practice') startLot(room, now);
  return room;
}

export function startLot(room, now) {
  room.status = 'bidding';
  room.price = 0;
  room.lead = null;
  room.raised = [];
  room.deadline = now + lotDuration(room);
  room.nextAt = null;
  addEvent(room,{kind:'lot', lot:room.lot});
}

export function balance(room, team) {
  return (room.settings?.purse ?? purse) + earnedBonus(room,team) - room.results.reduce((total, result) => result.team === team ? total + result.price : total, 0);
}

export function roster(room, team) {
  return room.results.filter(result => result.team === team);
}

export function nextBid(room) {
  if (!room.lead) return lotBase(room);
  const step = room.price < 200 ? 10 : room.price < 500 ? 25 : 50;
  return room.price + step;
}

export function bid(room, team, amount, now) {
  if (room.status !== 'bidding' || now >= room.deadline) return 'Bidding for this player has closed.';
  if (room.lead === team) return 'Your table already leads.';
  if (amount !== nextBid(room)) return 'The bid changed. Check the current price and try again.';
  if (roster(room, team).length >= squadLimit(room)) return 'Your squad is full.';
  if (amount > balance(room, team)) return 'Your remaining purse is too low.';
  room.lead = team;
  room.price = amount;
  room.deadline += 5000;
  room.raised = [team];
  addEvent(room,{kind:'bid', team, price:amount, lot:room.lot});
}

export function advance(room, now) {
  if (room.status === 'bidding' && now >= room.deadline) {
    room.status = 'result';
    room.deadline = null;
    room.nextAt = now + (room.lead ? soldRevealDuration + 150 : 500);
    const formerBonus = room.lead ? earnedBonus(room,room.lead) : 0;
    room.results.push({lot:room.lot, team:room.lead, price:room.price});
    addEvent(room,{kind:room.lead ? 'sold' : 'unsold', lot:room.lot, team:room.lead, price:room.price});
    if (room.lead && earnedBonus(room,room.lead) > formerBonus) {
      addEvent(room,{kind:'bonus',team:room.lead,price:varietyBonus});
    }
    return true;
  }
  if (room.status === 'result' && now >= room.nextAt) {
    const seated = Object.keys(room.seats);
    if (room.lot === lotCount(room) - 1 || (room.mode === 'online' && seated.every(id => roster(room,id).length >= maxSquad))) {
      room.status = 'finished';
      room.nextAt = null;
      addEvent(room,{kind:'finish'});
    } else {
      room.lot++;
      startLot(room,now);
    }
    return true;
  }
  return false;
}

export function practiceBid(room, now, random = Math.random) {
  if (room.status !== 'bidding' || room.deadline - now > duration - 3200) return false;
  if (random() > (room.lead ? 0.40 : 0.72)) return false;
  const next = nextBid(room);
  const choices = teams.filter(([team], index) => {
    if (team === room.host || team === room.lead) return false;
    const limit = lotBase(room) + 50 + (index * 83 + room.lot * 111) % 525;
    return next <= limit && next <= balance(room,team) && roster(room,team).length < maxSquad;
  });
  if (!choices.length) return false;
  return !bid(room,choices[Math.floor(random()*choices.length)][0],next,now);
}
