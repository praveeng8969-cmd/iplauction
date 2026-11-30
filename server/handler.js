import { guest } from './auth.js';
import { json, createRoom, handleRoom } from './rooms.js';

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
  if (!path.startsWith('/api/')) {
    return method === 'GET' ? serveStatic(url) : json({error:'Method not allowed.'},405);
  }
  if (!env.store || !env.sessionKey) return json({error:'The room service is unavailable.'},503);
  if (method === 'POST' && request.headers.get('Origin') !== url.origin) return json({error:'Invalid request origin.'},403);
  const user = await guest(request,env.sessionKey);
  const response = await roomRequest(request,env.store,path,method,user);
  if (user.cookie) response.headers.append('Set-Cookie',user.cookie);
  return response;
}

async function roomRequest(request,store,path,method,user) {
  if (method === 'GET' && path === '/api/me') return json({ready:true});
  if (method === 'POST' && path === '/api/rooms') {
    const data = await getBody(request);
    return data ? createRoom(store,user,data) : json({error:'Invalid request.'},400);
  }
  const match = path.match(/^\/api\/rooms\/(\d{6})(?:\/(\w+))?$/);
  if (!match) return json({error:'Page not found.'},404);
  const [,code,command='state'] = match;
  if (method === 'GET' && ['state','lookup'].includes(command)) return handleRoom(store,user,code,command,{});
  if (method === 'POST' && ['join','settings','start','bid','chat','pause','resume','finish'].includes(command)) {
    const data = await getBody(request);
    return data ? handleRoom(store,user,code,command,data) : json({error:'Invalid request.'},400);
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
