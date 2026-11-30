const cookieName = 'auction_guest';
const lifetime = 30 * 86400;
const idPattern = /^[a-f0-9-]{36}$/;
const encoder = new TextEncoder();
const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');

async function signer(secret) {
  return crypto.subtle.importKey('raw',encoder.encode('auction-guest-v1:' + secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}

export async function guest(request,secret) {
  const cookie = (request.headers.get('Cookie') ?? '').split(';').map(part => part.trim())
    .find(part => part.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  const [id,expires,signature] = (cookie ?? '').split('.');
  const key = await signer(secret);
  if (idPattern.test(id ?? '') && Number(expires) > Date.now() && /^[\w-]{43}$/.test(signature ?? '')) {
    const binary = atob(signature.replaceAll('-','+').replaceAll('_','/')+'=');
    if (await crypto.subtle.verify('HMAC',key,Uint8Array.from(binary,c=>c.charCodeAt(0)),encoder.encode(id+'.'+expires))) {
      return {subject:id};
    }
  }
  const subject = crypto.randomUUID();
  const value = subject + '.' + (Date.now()+lifetime*1000);
  const mac = encode(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(value))));
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return {subject,cookie:cookieName+'='+value+'.'+mac+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+lifetime+secure};
}
