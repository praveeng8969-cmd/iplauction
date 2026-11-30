import { handleRequest } from '../server/handler.js';
import { vercelDatabase } from '../server/libsql.js';

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/api/auction') {
      const route = url.searchParams.get('route') ?? '';
      if (!/^(?:api|auth)\/[\w/-]+$/.test(route)) return new Response('Not found',{status:404});
      url.pathname = '/' + route;
      url.searchParams.delete('route');
      request = new Request(url,request);
    }
    let DB;
    try {
      DB = await vercelDatabase(process.env);
    } catch {
      return Response.json({error:'The room database is temporarily unavailable.'},{
        status:503,headers:{'Cache-Control':'no-store'}
      });
    }
    return handleRequest(request,{DB,GOOGLE_CLIENT_ID:process.env.GOOGLE_CLIENT_ID});
  }
};
