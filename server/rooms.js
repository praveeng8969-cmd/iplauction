import { teams, players, playerAt, lotBase, mysteryLot, makeRoom, startLot, addEvent, bid, advance } from '../public/game.js';

export const roomCode = /^\d{6}$/;
export const defaults = {seconds:20,purse:12000,squad:8,mystery:true,bonus:true};
export const json = (data,status=200) => Response.json(data,{
  status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
});
const error = (message,status=400) => json({error:message},status);
const knownTeam = id => teams.some(([team]) => team === id);
const getTeam = (room,user) => Object.keys(room.members).find(team => room.members[team] === user.subject);

function snapshot(room,user) {
  const {owner,members,order,...shared} = room;
  const catalog = Object.fromEntries(room.results.map(({lot}) => [lot,playerAt(room,lot)]));
  if (room.status !== 'waiting' && !mysteryLot(room)) catalog[room.lot] = playerAt(room);
  if (room.status !== 'waiting' && room.lot + 1 < players.length && !mysteryLot(room,room.lot + 1)) {
    catalog[room.lot + 1] = playerAt(room,room.lot + 1);
  }
  return {room:{...shared,catalog,base:lotBase(room)}, team:getTeam(room,user), isHost:owner === user.subject, serverNow:Date.now()};
}

function settingsFrom(data) {
  if (!data || typeof data !== 'object') return null;
  const {seconds,purse,squad,mystery,bonus} = data;
  if (![10,15,20,30,45].includes(seconds) || ![8000,10000,12000,15000].includes(purse) ||
    ![4,6,8,10].includes(squad) || typeof mystery !== 'boolean' || typeof bonus !== 'boolean') return null;
  return {seconds,purse,squad,mystery,bonus};
}

export async function listRooms(db,user) {
  const result = await db.prepare(`
    SELECT r.state FROM rooms r
    WHERE EXISTS (
      SELECT 1 FROM json_each(r.state,'$.members') membership WHERE membership.value = ?
    )
    ORDER BY r.updated_at DESC LIMIT 20
  `).bind(user.subject).all();
  return json({rooms:result.results.map(({state}) => {
    const room = JSON.parse(state);
    return {code:room.code, status:room.status, lot:room.lot, team:getTeam(room,user), count:Object.keys(room.members).length};
  })});
}

export async function createRoom(db,user,data) {
  if (!knownTeam(data.team)) return error('Choose a franchise to create a room.');
  const settings = data.settings ? settingsFrom(data.settings) : defaults;
  if (!settings) return error('Choose valid auction settings.');
  for (let attempts=0;attempts<12;attempts++) {
    const random = crypto.getRandomValues(new Uint32Array(1))[0];
    const code = String(100000 + random % 900000);
    const room = makeRoom(code,'online',data.team,user.name,Date.now());
    Object.assign(room,{owner:user.subject,members:{[data.team]:user.subject},settings,chat:[],chatId:0,revision:0});
    const result = await db.prepare('INSERT OR IGNORE INTO rooms (code,version,state,updated_at) VALUES (?,0,?,?)')
      .bind(code,JSON.stringify(room),Date.now()).run();
    if (result.meta.changes) return json(snapshot(room,user),201);
  }
  return error('A room code could not be assigned. Try again.',503);
}

function makeChange(room,user,command,data,now) {
  const team = getTeam(room,user);
  if (command === 'join') {
    if (team) return false;
    if (room.status !== 'waiting') return error('This auction has already started.',409);
    if (!knownTeam(data.team)) return error('Choose a franchise to join.');
    if (room.members[data.team]) return error('That franchise table is already taken.',409);
    room.members[data.team] = user.subject;
    room.seats[data.team] = user.name;
    addEvent(room,{kind:'join',team:data.team});
    return true;
  }
  if (!team) return error('Join this room first.',403);
  if (command === 'chat') {
    const message = typeof data.message === 'string' ? data.message.trim() : '';
    if (!message || message.length > 500) return error('Enter a message of up to 500 characters.');
    if (room.chat.some(entry => entry.team === team && now-entry.at < 1200)) {
      return error('Wait a moment before sending another message.',429);
    }
    room.chat.push({id:++room.chatId,team,name:room.seats[team],message,at:now});
    if (room.chat.length > 100) room.chat.shift();
    return true;
  }
  if (command === 'bid') {
    if (data.lot !== room.lot) return error('This lot has already closed.',409);
    const problem = bid(room,team,data.amount,now);
    return problem ? error(problem,409) : true;
  }
  if (!['settings','start','pause','resume'].includes(command)) return error('Unknown room action.',404);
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
    if (room.settings.mystery) {
      room.order = players.map((_,index) => index);
      for (let i=room.order.length-1;i>0;i--) {
        const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i+1);
        [room.order[i],room.order[j]] = [room.order[j],room.order[i]];
      }
    }
    startLot(room,now);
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

export async function handleRoom(db,user,code,command,data) {
  if (!roomCode.test(code)) return error('Enter a six-digit room code.');
  if (command === 'join') {
    const minute = Math.floor(Date.now()/60000);
    const limit = await db.prepare(`
      INSERT INTO join_limits (subject,window,attempts) VALUES (?,?,1)
      ON CONFLICT(subject) DO UPDATE SET
        attempts=CASE WHEN join_limits.window=excluded.window THEN join_limits.attempts+1 ELSE 1 END,
        window=excluded.window
      RETURNING attempts
    `).bind(user.subject,minute).first();
    if (limit.attempts > 15) return error('Too many join attempts. Try again in a minute.',429);
  }
  for (let attempt=0;attempt<8;attempt++) {
    const row = await db.prepare('SELECT version,state FROM rooms WHERE code = ?').bind(code).first();
    if (!row) return error('Room code is unavailable.',404);
    const room = JSON.parse(row.state);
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
    if (!advanced && !changed) return json(snapshot(room,user));
    room.revision = row.version + 1;
    const saved = await db.prepare('UPDATE rooms SET state = ?, version = version+1, updated_at = ? WHERE code = ? AND version = ?')
      .bind(JSON.stringify(room),now,code,row.version).run();
    if (saved.meta.changes) return json(snapshot(room,user));
  }
  return error('The room is busy. Try again.',409);
}
