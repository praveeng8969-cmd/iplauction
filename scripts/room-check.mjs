import assert from 'node:assert/strict';
import { localDatabase } from './database.mjs';
import worker from '../dist/server/index.js';
import { bid as placeBid, lotCount, makeRoom, nextBid, playerAt, players, squadLimit, teams } from '../public/game.js';

import { bestXI } from '../public/scoring.js';

const origin = 'http://localhost:4173';
const env = {DB:localDatabase(),GUEST_SESSION_KEY:'local-integration-test-key'};
function call(path,{data, cookie, siteOrigin=origin}={}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (data !== undefined) Object.assign(headers,{Origin:siteOrigin,'Content-Type':'application/json'});
  return worker.fetch(new Request(origin+path,{
    method:data === undefined ? 'GET' : 'POST',
    headers,
    body:data === undefined ? undefined : JSON.stringify(data)
  }),env);
}
assert.match(await (await call('/')).text(),/Create or join a room/);
async function guest() {
  const response = await call('/api/me');
  assert.deepEqual(await response.json(),{ready:true});
  return response.headers.getSetCookie()[0].split(';',1)[0];
}
const host = await guest();
const friend = await guest();
const outsider = await guest();
const guestCookie = friend;
assert.notEqual(host,guestCookie);
assert.equal((await call('/api/rooms',{cookie:host,data:{team:'CHE'}})).status,400);

const created = await call('/api/rooms',{cookie:host,data:{team:'CHE',name:'Host'}});
assert.equal(created.status,201);
let {room} = await created.json();
assert.match(room.code,/^\d{6}$/);
assert.equal(room.status,'waiting');
for (const key of ['owner','members','order']) assert.ok(!(key in room));
const path = '/api/rooms/' + room.code;
assert.equal((await call(path,{cookie:outsider})).status,403);
assert.equal((await call(path+'/start',{cookie:host,data:{}})).status,409);
assert.equal((await call(path+'/join',{cookie:guestCookie,data:{team:'CHE',name:'Guest'}})).status,409);
assert.equal((await call(path+'/join',{cookie:guestCookie,data:{team:'MUM',name:'Guest'}})).status,200);
const settings = {seconds:10,purse:8000,squad:4,mystery:true,bonus:true};
assert.equal((await call(path+'/settings',{cookie:guestCookie,data:settings})).status,403);
assert.equal((await call(path+'/settings',{cookie:host,data:settings})).status,200);
assert.equal((await call(path+'/chat',{cookie:guestCookie,data:{message:'Ready!'},siteOrigin:'https://unrelated.invalid'})).status,403);
assert.equal((await call(path+'/chat',{cookie:guestCookie,data:{message:'Ready!'}})).status,200);
const current = await (await call(path,{cookie:host})).json();
assert.equal(current.room.chat.at(-1).message,'Ready!');
assert.equal((await call(path+'/chat',{cookie:guestCookie,data:{message:'Another message'}})).status,429);
const started=await (await call(path+'/start',{cookie:host,data:{}})).json();
assert.equal(started.room.settings.seconds,10);
assert.equal(started.room.status,'bidding');
const bid = {lot:0,amount:nextBid(started.room)};
const bids = await Promise.all([call(path+'/bid',{cookie:host,data:bid}),call(path+'/bid',{cookie:guestCookie,data:bid})]);
assert.deepEqual(bids.map(response => response.status).sort(),[200,409]);
assert.equal((await call(path+'/pause',{cookie:guestCookie,data:{}})).status,403);
assert.equal((await (await call(path+'/pause',{cookie:host,data:{}})).json()).room.status,'paused');
assert.equal((await (await call(path+'/resume',{cookie:host,data:{}})).json()).room.status,'bidding');

const record = await env.DB.prepare('SELECT state FROM rooms WHERE code = ?').bind(room.code).first();
const internal = JSON.parse(record.state);
internal.lot = 4;
internal.lead = 'CHE';
internal.price = 250;
internal.deadline = Date.now()+5000;
await env.DB.prepare('UPDATE rooms SET state = ? WHERE code = ?').bind(JSON.stringify(internal),room.code).run();
room = (await (await call(path,{cookie:guestCookie})).json()).room;
assert.equal(playerAt(room),undefined);
assert.equal(typeof room.base,'number');
internal.deadline = Date.now()-100;
await env.DB.prepare('UPDATE rooms SET state = ? WHERE code = ?').bind(JSON.stringify(internal),room.code).run();
room = (await (await call(path,{cookie:guestCookie})).json()).room;
assert.equal(room.status,'result');
assert.ok(playerAt(room));
assert.equal(room.results.at(-1).team,'CHE');
const resumed = await (await call(path+'/lookup',{cookie:guestCookie})).json();
assert.equal(resumed.room.code,room.code);
assert.equal(resumed.team,'MUM');
const tampered = host.slice(0,-2) + (host.at(-2) === 'A' ? 'B' : 'A') + host.at(-1);
assert.equal((await call(path,{cookie:tampered})).status,403);

const full = await (await call('/api/rooms',{cookie:host,data:{team:'CHE',name:'Host'}})).json();
const joinPath = '/api/rooms/' + full.room.code + '/join';
for (const [team] of teams.slice(1)) {
  const cookie = await guest();
  assert.equal((await call(joinPath,{cookie,data:{team,name:'Player '+team}})).status,200);
}
assert.equal((await call(joinPath,{cookie:outsider,data:{team:'CHE',name:'Eleventh player'}})).status,409);
const fullState = await (await call('/api/rooms/'+full.room.code,{cookie:host})).json();
assert.equal(Object.keys(fullState.room.seats).length,10);
assert.equal(lotCount(room),369);
assert.equal(squadLimit(room),13);
assert.equal((await call(path+'/pause',{cookie:host,data:{}})).status,200);
assert.equal((await (await call(path+'/finish',{cookie:host,data:{}})).json()).room.status,'finished');

const gradeRoom = makeRoom('900901','practice','CHE','Host',0);
const fixed = [
  ...players.filter(([ ,country,role]) => country === 'India' && role === 'Wicketkeeper').slice(0,1),
  ...players.filter(([ ,country,role]) => country === 'India' && role === 'Batter').slice(0,4),
  ...players.filter(([ ,country,role]) => country === 'India' && role === 'Bowler').slice(0,5),
  ...players.filter(([ ,country,role]) => country === 'India' && role === 'All-rounder').slice(0,3),
];
gradeRoom.results = fixed.map((player,index) => ({lot:players.indexOf(player),team:'CHE',price:100,index}));
const lineup = bestXI(gradeRoom,'CHE');
assert.equal(lineup.entries.length,11);
assert.equal(lineup.valid,true);
assert.ok(lineup.score > 0 && lineup.score <= 10);
assert.match(placeBid(gradeRoom,'CHE',nextBid(gradeRoom),1),/full/);
gradeRoom.results = gradeRoom.results.slice(1);
assert.equal(bestXI(gradeRoom,'CHE').valid,false);
console.log('Passed 369-player pool, 13-player cap, host finishing and XI scoring.');
console.log('Passed guest sessions, room capacity, host controls, chat, bid concurrency, mystery reveal and same-device recovery.');
