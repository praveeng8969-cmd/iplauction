import { auctionPlayers } from './players.js';
import { experiencedPlayers } from './experienced.js';
import { customPlayers } from './custom-players.js';
import { rankedPlayers } from './ranked-players.js';
import { activePlayers, adjustedActivePlayers } from './active-players.js';

import { mockFormat, mockShortlist, mockTeams } from './mock-auction.js';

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
export const purse = 12000;
export const maxSquad = 15;
export const tradeLimit = 4;
export const tradeLots = (first,second) => [first,second].filter(lot => lot !== undefined);
export const players = adjustedActivePlayers;
export const currentPool = 'ipl-ranked-v3';
export const currentRatingVersion = 1;
const activeRankedPool = 'ipl-ranked-v2';
const formerRankedPool = 'ipl-ranked-v1';
const customPool = 'ipl-custom-v1';
export const categoryNames = {
  MARQ:'Marquee', BAT:'Batter', WK:'Wicketkeeper', AR:'All-rounder', FAST:'Fast bowler', SPIN:'Spinner',
  UBAT:'Uncapped batter', UAR:'Uncapped all-rounder', UWK:'Uncapped wicketkeeper',
  UFAST:'Uncapped fast bowler', USPIN:'Uncapped spinner'
};
export const isMock = room => room?.pool === mockFormat;
export const mockPurse = team => mockTeams[team]?.[0];
const nameKey = name => name.toLowerCase().replace(/[^a-z0-9]/g,'');
const knownPlayers = new Map([...auctionPlayers,...experiencedPlayers,...customPlayers,...players]
  .map(player => [nameKey(player[0]),player]));
const mockAliases = {
  mohdarshadkhan:'arshadkhan',
  varunchakaravarthy:'varunchakravarthy',
  smaranravichandran:'smaranravichandaran'
};
function mockPlayer(name,country,role,price,set,category) {
  const key = nameKey(name);
  const existing = knownPlayers.get(mockAliases[key] ?? key);
  const initials = name.split(/\s+/).slice(0,2).map(part => part[0]).join('');
  return [name,country,role,price,initials,set,existing?.[6] ?? null,category];
}

const mockPool = mockShortlist.map(([name,country,role,price,set,status]) => {
  const code = {'Batter':'BAT','Wicketkeeper':'WK','All-rounder':'AR','Fast bowler':'FAST','Spin bowler':'SPIN'}[role];
  return mockPlayer(name,country,role,price,set,status === 'Capped' ? code : 'U'+code);
});

const mockRetentions = Object.entries(mockTeams).flatMap(([team,[,names]]) => names.map(entry => {
  const overseas = entry.endsWith('*');
  const name = overseas ? entry.slice(0,-1) : entry;
  const key = nameKey(name);
  const existing = knownPlayers.get(mockAliases[key] ?? key);
  const country = overseas && existing?.[1] !== 'India' ? existing?.[1] ?? 'Overseas' : overseas ? 'Overseas' : 'India';
  return [team,mockPlayer(name,country,existing?.[2] ?? 'Fast bowler',0,'Retained',existing?.[7])];
}));

export const playerCategory = player => categoryNames[player?.[7]] ?? player?.[2] ?? '';
export const orderedPool = room => [currentPool,activeRankedPool,formerRankedPool,customPool,'ipl-experienced-v1',mockFormat].includes(room.pool);
const basePoolFor = room => isMock(room) ? mockPool : room.pool === currentPool ? players : room.pool === activeRankedPool ? activePlayers : room.pool === formerRankedPool ? rankedPlayers : room.pool === customPool ? customPlayers : room.pool === 'ipl-experienced-v1' ? experiencedPlayers : room.pool === 'ipl-2026' ? auctionPlayers : legacyPlayers;
export const poolFor = room => room.guestPlayers?.length ? [...basePoolFor(room),...room.guestPlayers] : basePoolFor(room);
export const lotCount = room => room.lotTotal ?? room.order?.length ?? poolFor(room).length;
export const varietyBonus = 500;
export const lotSet = (room,lot,player) => room.reauctionStart != null && lot >= room.reauctionStart
  ? 'Unsold round' : player?.[5];
export function playerAt(room,lot=room.lot) {
  if (room.catalog) return room.catalog[lot];
  if (isMock(room) && lot < 0) return mockRetentions[-lot-1]?.[1];
  const index = room.order?.[lot] ?? lot;
  const pool = basePoolFor(room);
  return pool[index] ?? room.guestPlayers?.[index - pool.length];
}
export const lotBase = room => playerAt(room)?.[3] ?? room.base;
export const lotDuration = room => (room.settings?.seconds ?? duration / 1000) * 1000;
export const squadLimit = room => room?.settings?.squad ?? maxSquad;
export const overseasCount = (room, team) =>
  roster(room,team).filter(({lot}) => playerAt(room,lot)[1] !== 'India').length;
export const mockSquadLimit = 25;
export const mockOverseasLimit = 8;
export const mysteryLot = (room, lot = room.lot) => Boolean(playerAt(room,lot)?.[7] !== 'GUEST' && room.reauctionStart == null && !orderedPool(room) && room.settings?.mystery && [4, 9, 14].includes(lot));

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
  if (![currentPool,activeRankedPool,formerRankedPool,customPool,mockFormat].includes(room.pool) || !room.order) return;
  const pool = poolFor(room);
  room.order.sort((a,b) => pool[a][5].localeCompare(pool[b][5]));
}

export function makeRoom(code, mode, team, name, now, format) {
  const room = {code, mode, pool:format === mockFormat ? mockFormat : currentPool, status:'waiting', lot:0, deadline:null, nextAt:null, lead:null, price:0,
    seats:{[team]:name}, host:team, events:[], eventId:0, results:[], raised:[]};
  if (isMock(room)) {
    room.settings = {seconds:duration / 1000,mystery:false,bonus:false,squad:mockSquadLimit};
    room.results = mockRetentions.map(([team],index) => ({lot:-index-1,team,price:0,retained:true}));
  }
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
  room.lotBids = [];
  room.deadline = now + lotDuration(room);
  room.nextAt = null;
  addEvent(room,{kind:'lot', lot:room.lot});
}

export function balance(room, team) {
  return (isMock(room) ? mockPurse(team) ?? 0 : room.settings?.purse ?? purse) + earnedBonus(room,team) + (room.tradeCash?.[team] ?? 0)
    - room.results.reduce((total, result) => result.team === team ? total + result.price : total, 0);
}

export function roster(room, team) {
  return room.results.filter(({lot,team:buyer}) => (room.tradeOwners?.[lot] ?? buyer) === team);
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
  if (isMock(room) && playerAt(room)[1] !== 'India' && overseasCount(room,team) >= mockOverseasLimit) {
    return 'Your overseas slots are full.';
  }
  if (amount > balance(room, team)) return 'Your remaining purse is too low.';
  room.lead = team;
  room.price = amount;
  room.deadline = Math.min(room.deadline + 5000,now + lotDuration(room));
  (room.lotBids ??= room.events.filter(event => event.kind === 'bid' && event.lot === room.lot).reverse())
    .push({team,price:amount});
  room.raised = [team];
  addEvent(room,{kind:'bid', team, price:amount, lot:room.lot});
}

export const canRequestFinish = room => !room.finishRequested && ['bidding','result','paused'].includes(room.status);
export const canTrade = room => ['bidding','result','paused','review'].includes(room.status);
export function queueGuestPlayer(room,name,basePrice) {
  const poolSize = basePoolFor(room).length;
  room.order ??= basePoolFor(room).map((_,index) => index);
  const guests = room.guestPlayers ??= [];
  const index = poolSize + guests.length;
  guests.push([name,'India','Batter',basePrice,'','Guest lot',null,'GUEST']);
  let next = room.lot + 1;
  while (room.order[next] >= poolSize) next++;
  room.order.splice(next,0,index);
}

export const hasOpenBid = room => Boolean(room.lead) &&
  (room.status === 'bidding' || (room.status === 'paused' && room.pause?.phase === 'bidding'));

function startReview(room) {
  room.status = 'review';
  room.lead = null;
  room.deadline = null;
  room.nextAt = null;
  room.confirmed = [];
  delete room.finishRequested;
  addEvent(room,{kind:'review'});
}

export function requestFinish(room, now) {
  const {status,pause} = room;
  const settleBid = hasOpenBid(room);
  delete room.pause;
  if (settleBid) {
    room.finishRequested = true;
    room.status = 'bidding';
    room.deadline = now;
    advance(room,now);
  } else if (status === 'result' || pause?.phase === 'result') {
    room.finishRequested = true;
    room.status = 'result';
    room.nextAt = status === 'result' ? room.nextAt : now + Math.max(0,pause.remaining);
  } else {
    startReview(room);
  }
}

export function advance(room, now) {
  if (room.status === 'bidding' && now >= room.deadline) {
    room.status = 'result';
    room.deadline = null;
    room.nextAt = now + 4200;
    const formerBonus = room.lead ? earnedBonus(room,room.lead) : 0;
    if (room.reauctionStart != null) {
      const source = room.order[room.lot];
      room.results = room.results.filter(({lot,team}) => team || room.order[lot] !== source);
    }
    room.results.push({lot:room.lot, team:room.lead, price:room.price});
    addEvent(room,{kind:room.lead ? 'sold' : 'unsold', lot:room.lot, team:room.lead, price:room.price});
    if (room.lead && earnedBonus(room,room.lead) > formerBonus) {
      addEvent(room,{kind:'bonus',team:room.lead,price:varietyBonus});
    }
    return true;
  }
  if (room.status === 'result' && now >= room.nextAt) {
    if (room.finishRequested) {
      startReview(room);
      return true;
    }
    const activeTeams = room.mode === 'online' ? Object.keys(room.seats) : teams.map(([team]) => team);
    const full = activeTeams.every(team => roster(room,team).length >= squadLimit(room));
    if (!full && room.lot < lotCount(room) - 1) {
      room.lot++;
      startLot(room,now);
    } else if (!full && startReauction(room,now)) {
      return true;
    } else if (room.mode === 'online') {
      startReview(room);
    } else {
      finishAuction(room);
    }
    return true;
  }
  return false;
}

function startReauction(room,now) {
  if (room.reauctionStart != null) return false;
  const unsold = room.results.filter(result => !result.team);
  if (!unsold.length) return false;
  room.order ??= poolFor(room).map((_,index) => index);
  room.reauctionStart = room.order.length;
  room.order.push(...unsold.map(({lot}) => room.order[lot]));
  room.lot = room.reauctionStart;
  addEvent(room,{kind:'reauction'});
  startLot(room,now);
  return true;
}

export function finishAuction(room) {
  room.status = 'finished';
  room.ratingVersion = currentRatingVersion;
  room.lead = null;
  room.nextAt = null;
  addEvent(room,{kind:'finish'});
}

export function practiceBid(room, now, random = Math.random) {
  if (room.status !== 'bidding' || room.deadline - now > duration - 3200) return false;
  if (random() > (room.lead ? 0.40 : 0.72)) return false;
  const next = nextBid(room);
  const choices = teams.filter(([team], index) => {
    if (team === room.host || team === room.lead) return false;
    const limit = lotBase(room) + 50 + (index * 83 + room.lot * 111) % 525;
    return next <= limit && next <= balance(room,team) && roster(room,team).length < squadLimit(room);
  });
  if (!choices.length) return false;
  return !bid(room,choices[Math.floor(random()*choices.length)][0],next,now);
}
