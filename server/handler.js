import { beginGoogle, finishGoogle, googleReady, getSession, endSession } from './auth.js';
import { json, createRoom, listRooms, handleRoom } from './rooms.js';

async function getBody(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  let size=0;
  const decoder = new TextDecoder();
  let text='';
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 4096) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value,{stream:true});
  }
  try {
    const value=JSON.parse(text + decoder.decode());
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

async function route(request,env,serveStatic) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  if (!path.startsWith('/api/') && !path.startsWith('/auth/')) {
    return method === 'GET' ? serveStatic(url) : json({error:'Method not allowed.'},405);
  }
  if (method === 'GET' && path === '/api/me' && !env.DB) {
    return json({user:null,googleReady:false,storageReady:false});
  }
  if (!env.DB) return json({error:'The room database is unavailable.'},503);
  if (method === 'POST' && request.headers.get('Origin') !== url.origin) return json({error:'Invalid request origin.'},403);
  if (method === 'GET' && path === '/auth/google/start') return beginGoogle(request,env);
  if (method === 'POST' && path === '/auth/google/finish') return finishGoogle(request,env,await getBody(request));
  if (method === 'POST' && path === '/auth/logout') return endSession(request,env);

  const user = await getSession(request,env);
  if (method === 'GET' && path === '/api/me') return json({user:user ? {name:user.name} : null, googleReady:googleReady(env)});
  if (!user) return json({error:'Sign in with Google to enter shared rooms.'},401);
  if (method === 'GET' && path === '/api/rooms') return listRooms(env.DB,user);
  if (method === 'POST' && path === '/api/rooms') {
    const data = await getBody(request);
    return data ? createRoom(env.DB,user,data) : json({error:'Invalid request.'},400);
  }
  const match = path.match(/^\/api\/rooms\/(\d{6})(?:\/(\w+))?$/);
  if (!match) return json({error:'Page not found.'},404);
  const [,code,command='state'] = match;
  if (method === 'GET' && ['state','lookup'].includes(command)) return handleRoom(env.DB,user,code,command,{});
  if (method === 'POST' && ['join','settings','start','bid','chat','pause','resume'].includes(command)) {
    const data = await getBody(request);
    return data ? handleRoom(env.DB,user,code,command,data) : json({error:'Invalid request.'},400);
  }
  return json({error:'Method not allowed.'},405);
}

export async function handleRequest(request,env,serveStatic = () => json({error:'Page not found.'},404)) {
    try {
      return await route(request,env,serveStatic);
    } catch (err) {
      console.error('Auction request failed',err instanceof Error ? err.name : 'unknown');
      return json({error:'The auction service is temporarily unavailable.'},503);
    }
}
