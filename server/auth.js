import { createRemoteJWKSet, jwtVerify } from 'jose';
import { json } from './rooms.js';

const sessionCookie = 'auction_session';
const nonceCookie = 'auction_google_nonce';
const life = 30 * 24 * 60 * 60;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const enc = new TextEncoder();
const b64 = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const digest = async value => b64(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(value))));
const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
export const googleReady = env => /^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(env.GOOGLE_CLIENT_ID ?? '');

function getCookie(req,name) {
  return (req.headers.get('Cookie') ?? '').split(';').map(part => part.trim())
    .find(part => part.startsWith(name + '='))?.slice(name.length + 1);
}

function cookie(name,value,seconds,req) {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return name + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + seconds + secure;
}

export async function getSession(req,env) {
  const token = getCookie(req,sessionCookie) ?? '';
  if (!tokenPattern.test(token)) return null;
  return env.DB.prepare('SELECT subject,name FROM sessions WHERE digest = ? AND expires > ?')
    .bind(await digest(token),Date.now()).first();
}

export async function endSession(req,env) {
  const token = getCookie(req,sessionCookie) ?? '';
  if (tokenPattern.test(token)) {
    await env.DB.prepare('DELETE FROM sessions WHERE digest = ?').bind(await digest(token)).run();
  }
  return new Response(null,{status:204,headers:{'Set-Cookie':cookie(sessionCookie,'',0,req),'Cache-Control':'no-store'}});
}

export function beginGoogle(req,env) {
  if (!googleReady(env)) return json({error:'Google sign-in is awaiting site configuration.'},503);
  const nonce = random();
  const response = json({clientId:env.GOOGLE_CLIENT_ID,nonce});
  response.headers.set('Set-Cookie',cookie(nonceCookie,nonce,600,req));
  return response;
}

export async function finishGoogle(req,env,data) {
  if (!googleReady(env)) return json({error:'Google sign-in is awaiting site configuration.'},503);
  const nonce = getCookie(req,nonceCookie) ?? '';
  if (!tokenPattern.test(nonce) || typeof data?.credential !== 'string') {
    return json({error:'Google sign-in expired. Reopen Rooms and try again.'},400);
  }
  let profile;
  try {
    ({payload:profile} = await jwtVerify(data.credential,keys,{
      algorithms:['RS256'],
      issuer:['https://accounts.google.com','accounts.google.com'],
      audience:env.GOOGLE_CLIENT_ID,
      requiredClaims:['sub','exp','iat','nonce'],
      clockTolerance:5,
      maxTokenAge:'10m'
    }));
  } catch {
    return json({error:'Google could not verify this sign-in. Reopen Rooms and try again.'},401);
  }
  if (profile.nonce !== nonce || !/^[A-Za-z0-9_-]{1,255}$/.test(profile.sub)) {
    return json({error:'Google could not verify this sign-in. Reopen Rooms and try again.'},401);
  }
  const name = typeof profile.name === 'string' ? profile.name.trim().slice(0,60) : '';
  const token = random();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires <= ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (digest,subject,name,expires) VALUES (?,?,?,?)')
      .bind(await digest(token),profile.sub,name || 'Franchise owner',now+life*1000)
  ]);
  const response = json({signedIn:true});
  response.headers.append('Set-Cookie',cookie(nonceCookie,'',0,req));
  response.headers.append('Set-Cookie',cookie(sessionCookie,token,life,req));
  return response;
}
