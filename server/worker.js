import assets from './assets.generated.js';
import { handleRequest } from './handler.js';

function staticResponse(url) {
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  const asset = Object.hasOwn(assets,path) ? assets[path] : null;
  if (!asset) return new Response('Not found',{status:404});
  const [type,body] = asset;
  return new Response(Uint8Array.from(atob(body),character => character.charCodeAt(0)),{
    headers:{
      'Content-Type':type,'X-Content-Type-Options':'nosniff',
      'Cache-Control':path.startsWith('/assets/') ? 'public, max-age=86400' : 'no-cache',
      'Referrer-Policy':'same-origin',
      'Content-Security-Policy':"default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; connect-src 'self' https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; img-src 'self' data:; base-uri 'none'; form-action 'self'; object-src 'none'"
    }
  });
}

export default {
  fetch(request,env) {
    return handleRequest(request,env,staticResponse);
  }
};
