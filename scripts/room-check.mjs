import assert from 'node:assert/strict';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { localDatabase } from './database.mjs';
import worker from '../dist/server/index.js';
import { nextBid, playerAt } from '../public/game.js';

const origin = 'http://localhost:4173';
const env = {DB:localDatabase()};
const clientId = 'auction-check.apps.googleusercontent.com';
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
const me = await call('/api/me');
assert.deepEqual(await me.json(),{user:null,googleReady:false});
assert.equal((await call('/api/rooms')).status,401);
assert.equal((await call('/auth/google/start')).status,503);
assert.match(await (await call('/')).text(),/Auction rooms/);

env.GOOGLE_CLIENT_ID = clientId;
const {publicKey,privateKey} = await generateKeyPair('RS256');
const jwk = {...await exportJWK(publicKey),kid:'room-test',alg:'RS256',use:'sig'};
const originalFetch = globalThis.fetch;
globalThis.fetch = async url => {
  assert.equal(String(url),'https://www.googleapis.com/oauth2/v3/certs');
  return Response.json({keys:[jwk]});
};
async function signin(subject,name,checkInvalid = false) {
  const start = await call('/auth/google/start');
  const nonceCookie = start.headers.getSetCookie()[0].split(';',1)[0];
  const {nonce} = await start.json();
  const createToken = audience => new SignJWT({nonce,name})
    .setProtectedHeader({alg:'RS256',kid:'room-test'})
    .setIssuer('https://accounts.google.com').setAudience(audience).setSubject(subject)
    .setIssuedAt().setExpirationTime('5m').sign(privateKey);
  if (checkInvalid) {
    assert.equal((await call('/auth/google/finish',{cookie:nonceCookie,data:{credential:await createToken('wrong-audience')}})).status,401);
  }
  const end = await call('/auth/google/finish',{cookie:nonceCookie,data:{credential:await createToken(clientId)}});
  assert.equal(end.status,200);
  return end.headers.getSetCookie().find(cookie => cookie.startsWith('auction_session=')).split(';',1)[0];
}
const host = await signin('owner-subject','Host',true);
const guest = await signin('guest-subject','Guest');
const outsider = await signin('outside-subject','Outside');
globalThis.fetch = originalFetch;

const created = await call('/api/rooms',{cookie:host,data:{team:'CHE'}});
assert.equal(created.status,201);
let {room} = await created.json();
assert.match(room.code,/^\d{6}$/);
assert.equal(room.status,'waiting');
for (const key of ['owner','members','order']) assert.ok(!(key in room));
const path = '/api/rooms/' + room.code;
assert.equal((await call(path,{cookie:outsider})).status,403);
assert.equal((await call(path+'/start',{cookie:host,data:{}})).status,409);
assert.equal((await call(path+'/join',{cookie:guest,data:{team:'CHE'}})).status,409);
assert.equal((await call(path+'/join',{cookie:guest,data:{team:'MUM'}})).status,200);
const settings = {seconds:10,purse:8000,squad:4,mystery:true,bonus:true};
assert.equal((await call(path+'/settings',{cookie:guest,data:settings})).status,403);
assert.equal((await call(path+'/settings',{cookie:host,data:settings})).status,200);
assert.equal((await call(path+'/chat',{cookie:guest,data:{message:'Ready!'},siteOrigin:'https://unrelated.invalid'})).status,403);
assert.equal((await call(path+'/chat',{cookie:guest,data:{message:'Ready!'}})).status,200);
const current = await (await call(path,{cookie:host})).json();
assert.equal(current.room.chat.at(-1).message,'Ready!');
assert.equal((await call(path+'/chat',{cookie:guest,data:{message:'Another message'}})).status,429);
const started=await (await call(path+'/start',{cookie:host,data:{}})).json();
assert.equal(started.room.settings.seconds,10);
assert.equal(started.room.status,'bidding');
const bid = {lot:0,amount:nextBid(started.room)};
const bids = await Promise.all([call(path+'/bid',{cookie:host,data:bid}),call(path+'/bid',{cookie:guest,data:bid})]);
assert.deepEqual(bids.map(response => response.status).sort(),[200,409]);
assert.equal((await call(path+'/pause',{cookie:guest,data:{}})).status,403);
assert.equal((await (await call(path+'/pause',{cookie:host,data:{}})).json()).room.status,'paused');
assert.equal((await (await call(path+'/resume',{cookie:host,data:{}})).json()).room.status,'bidding');

const record = await env.DB.prepare('SELECT state FROM rooms WHERE code = ?').bind(room.code).first();
const internal = JSON.parse(record.state);
internal.lot = 4;
internal.lead = 'CHE';
internal.price = 250;
internal.deadline = Date.now()+5000;
await env.DB.prepare('UPDATE rooms SET state = ? WHERE code = ?').bind(JSON.stringify(internal),room.code).run();
room = (await (await call(path,{cookie:guest})).json()).room;
assert.equal(playerAt(room),undefined);
assert.equal(typeof room.base,'number');
internal.deadline = Date.now()-100;
await env.DB.prepare('UPDATE rooms SET state = ? WHERE code = ?').bind(JSON.stringify(internal),room.code).run();
room = (await (await call(path,{cookie:guest})).json()).room;
assert.equal(room.status,'result');
assert.ok(playerAt(room));
assert.equal(room.results.at(-1).team,'CHE');
const saved = await (await call('/api/rooms',{cookie:guest})).json();
assert.equal(saved.rooms[0].code,room.code);
assert.equal((await call('/auth/logout',{cookie:guest,data:{}})).status,204);
assert.equal((await call(path,{cookie:guest})).status,401);
console.log('Passed Google token checks, room membership and host permissions, chat, simultaneous bids, pause/resume, mystery reveal and saved room recovery.');
