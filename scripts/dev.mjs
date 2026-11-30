import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { localDatabase } from './database.mjs';
import worker from '../dist/server/index.js';

const env = {GUEST_SESSION_KEY:process.env.GUEST_SESSION_KEY ?? crypto.randomUUID(),DB:localDatabase('.auction-preview.sqlite')};
const server = createServer(async (req,res) => {
  try {
    const init = {method:req.method,headers:req.headers};
    if (!['GET','HEAD'].includes(req.method)) {
      init.body=Readable.toWeb(req);
      init.duplex='half';
    }
    const origin = 'http://' + req.headers.host;
    const response = await worker.fetch(new Request(origin+req.url,init),env);
    for (const [name,value] of response.headers) if (name !== 'set-cookie') res.setHeader(name,value);
    const cookies = response.headers.getSetCookie();
    if (cookies.length) res.setHeader('Set-Cookie',cookies);
    res.writeHead(response.status);
    if (response.body) Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch {
    res.writeHead(500).end();
  }
});
server.listen(Number(process.env.PORT ?? 4173),process.env.HOST ?? '0.0.0.0');
