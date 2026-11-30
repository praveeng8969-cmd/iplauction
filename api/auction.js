import { handleRequest } from '../server/handler.js';
import { blobStore } from '../server/blob-store.js';

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/api/auction') {
      const route = url.searchParams.get('route') ?? '';
      if (!/^api\/[\w/-]+$/.test(route)) return new Response('Not found',{status:404});
      url.pathname = '/' + route;
      url.searchParams.delete('route');
      request = new Request(url,request);
    }
    const token = process.env.BLOB_READ_WRITE_TOKEN;
    return handleRequest(request,{
      store:token ? blobStore(token) : null,
      sessionKey:process.env.GUEST_SESSION_KEY || token
    });
  }
};
