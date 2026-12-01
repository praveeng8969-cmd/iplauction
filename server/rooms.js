import { giphyIdPattern, stickers } from '../public/stickers.js';
import { duration, teams, poolFor, lotCount, orderedPool, playerAt, lotBase, mysteryLot, makeRoom, restoreSetOrder, startLot, addEvent, bid, advance } from '../public/game.js';

export const roomCode = /^\d{6}$/;
export const defaults = {seconds:duration / 1000,purse:12000,mystery:false,bonus:true};
export const json = (data,status=200) => Response.json(data,{
  status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
});
const error = (message,status=400) => json({error:message},status);
const knownTeam = id => teams.some(([team]) => team === id);
const getTeam = (room,user) => Object.keys(room.members).find(team => room.members[team] === user.subject);

function snapshot(room,user) {
  if (room.status === 'waiting') restoreSetOrder(room);
  const {owner,members,order,...shared} = room;
  const upcomingStart = room.status === 'waiting' ? 0 : room.lot+1;
  const upcoming = [];
  if (room.order && room.status !== 'finished') {
    for (let index=upcomingStart;index<lotCount(room);index++) {
      upcoming.push({lot:index,player:mysteryLot(room,index) ? null : playerAt(room,index)});
    }
  }
  const catalog = Object.fromEntries(room.results.map(({lot}) => [lot,playerAt(room,lot)]));
  if (room.status !== 'waiting' && !mysteryLot(room)) catalog[room.lot] = playerAt(room);
  if (room.status !== 'waiting' && room.status !== 'finished' && room.lot + 1 < lotCount(room) && !mysteryLot(room,room.lot + 1)) {
    catalog[room.lot + 1] = playerAt(room,room.lot + 1);
  }
  return {room:{...shared,catalog,upcoming,base:lotBase(room)}, team:getTeam(room,user), isHost:owner === user.subject, serverNow:Date.now()};
}

function settingsFrom(data) {
  if (!data || typeof data !== 'object') return null;
  const {seconds,purse,mystery,bonus} = data;
  if (![10,15,20,30,45].includes(seconds) || ![8000,10000,12000,15000].includes(purse) ||
    typeof mystery !== 'boolean' || typeof bonus !== 'boolean') return null;
  return {seconds,purse,mystery,bonus};
}

function displayName(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g,' ') : '';
}

export async function createRoom(store,user,data) {
  const name = displayName(data.name);
  if (!name || name.length > 30) return error('Enter a name of up to 30 characters.');
  if (!knownTeam(data.team)) return error('Choose a franchise to create a room.');
  const settings = data.settings ? settingsFrom(data.settings) : defaults;
  if (!settings) return error('Choose valid auction settings.');
  for (let attempts=0;attempts<12;attempts++) {
    const random = crypto.getRandomValues(new Uint32Array(1))[0];
    const code = String(100000 + random % 900000);
    const room = makeRoom(code,'online',data.team,name,Date.now());
    Object.assign(room,{owner:user.subject,members:{[data.team]:user.subject},settings,chat:[],chatId:0,revision:0});
    if (await store.create(code,room)) return json(snapshot(room,user),201);
  }
  return error('A room code could not be assigned. Try again.',503);
}

export async function roomMembership(store,user,code) {
  const record = await store.load(code);
  return Boolean(record && getTeam(record.room,user));
}

function makeChange(room,user,command,data,now) {
  const team = getTeam(room,user);
  if (command === 'join') {
    if (team) return false;
    if (room.status !== 'waiting') return error('This auction has already started.',409);
    const name = displayName(data.name);
    if (!name || name.length > 30) return error('Enter a name of up to 30 characters.');
    if (Object.keys(room.members).length >= teams.length) return error('This room is full.',409);
    if (!knownTeam(data.team)) return error('Choose a franchise to join.');
    if (room.members[data.team]) return error('That franchise table is already taken.',409);
    room.members[data.team] = user.subject;
    room.seats[data.team] = name;
    addEvent(room,{kind:'join',team:data.team});
    return true;
  }
  if (!team) return error('Join this room first.',403);
  if (command === 'chat' || command === 'uploadedSticker') {
    const message = typeof data.message === 'string' ? data.message.trim() : '';
    const sticker = typeof data.sticker === 'string' && Object.hasOwn(stickers,data.sticker) ? data.sticker : null;
    const image = command === 'uploadedSticker' ? data.id : null;
    const gif = typeof data.gif === 'string' && giphyIdPattern.test(data.gif) ? data.gif : null;
    if ((!message && !sticker && !image && !gif) || message.length > 500) return error('Enter a message or choose a sticker.');
    if (room.chat.some(entry => entry.team === team && now-entry.at < 1200)) {
      return error('Wait a moment before sending another message.',429);
    }
    const gifContent = data.gifStill === true ? {gif,gifStill:true} : {gif};
    const content = image ? {image} : sticker ? {sticker} : gif ? gifContent : {message};
    room.chat.push({id:++room.chatId,team,name:room.seats[team],...content,at:now});
    if (room.chat.length > 100) room.chat.shift();
    return true;
  }
  if (command === 'bid') {
    if (data.lot !== room.lot) return error('This lot has already closed.',409);
    const problem = bid(room,team,data.amount,now);
    return problem ? error(problem,409) : true;
  }
  if (!['settings','start','pause','resume','finish'].includes(command)) return error('Unknown room action.',404);
  if (user.subject !== room.owner) return error('Only the room host can do that.',403);
  if (command === 'settings') {
    if (room.status !== 'waiting') return error('Settings are locked after the auction starts.',409);
    const settings = settingsFrom(data);
    if (!settings) return error('Choose valid auction settings.');
    room.settings = settings;
    return true;
  }
  if (command === 'start') {
    if (room.status !== 'waiting') return error('The auction has already started.',409);
    if (Object.keys(room.members).length < 2) return error('Seat at least two franchises before starting.',409);
    if (!orderedPool(room) && room.settings.mystery) {
      room.order = poolFor(room).map((_,index) => index);
      for (let i=room.order.length-1;i>0;i--) {
        const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i+1);
        [room.order[i],room.order[j]] = [room.order[j],room.order[i]];
      }
    }
    restoreSetOrder(room);
    startLot(room,now);
    return true;
  }
  if (command === 'finish') {
    if (room.status !== 'paused') return error('Pause the auction before finishing it.',409);
    if (room.pause?.phase === 'bidding' && room.lead) {
      room.status = 'bidding';
      room.deadline = now;
      advance(room,now);
    }
    room.status = 'finished';
    room.deadline = null;
    room.nextAt = null;
    delete room.pause;
    addEvent(room,{kind:'finish'});
    return true;
  }
  if (command === 'pause') {
    if (!['bidding','result'].includes(room.status) || room.pause) return error('The auction cannot be paused right now.',409);
    room.pause = {remaining:(room.deadline ?? room.nextAt) - now, phase:room.status};
    room.status = 'paused';
    room.deadline = null;
    room.nextAt = null;
    addEvent(room,{kind:'pause'});
    return true;
  }
  if (room.status !== 'paused' || !room.pause) return error('The auction is already running.',409);
  const {remaining,phase} = room.pause;
  room.status = phase;
  room[phase === 'bidding' ? 'deadline' : 'nextAt'] = now + Math.max(0,remaining);
  delete room.pause;
  addEvent(room,{kind:'resume'});
  return true;
}

export async function handleRoom(store,user,code,command,data) {
  if (!roomCode.test(code)) return error('Enter a six-digit room code.');
  for (let attempt=0;attempt<8;attempt++) {
    const record = await store.load(code);
    if (!record) return error('Room code is unavailable.',404);
    const room = record.room;
    if (!getTeam(room,user)) {
      if (command === 'lookup') {
        if (room.status !== 'waiting') return error('This room is no longer accepting new teams.',409);
        return json({code, taken:Object.keys(room.members), settings:room.settings});
      }
      if (command !== 'join') return error('Join this room first.',403);
    } else if (command === 'lookup') return json(snapshot(room,user));
    const now = Date.now();
    const advanced = advance(room,now);
    const changed = command === 'state' ? false : makeChange(room,user,command,data,now);
    if (changed instanceof Response) return changed;
    if (!advanced && !changed) {
      if (command === 'state' && data.since === room.revision) {
        return json({unchanged:true,revision:room.revision,serverNow:Date.now()});
      }
      return json(snapshot(room,user));
    }
    room.revision = record.version + 1;
    if (await store.save(code,room,record)) return json(snapshot(room,user));
  }
  return error('The room is busy. Try again.',409);
}
