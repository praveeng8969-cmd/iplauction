import { handleRequest } from '../server/handler.js';
import { blobStore } from '../server/blob-store.js';
import { bridgeStore } from '../server/bridge-store.js';

const {BLOB_READ_WRITE_TOKEN,ROOM_BRIDGE_URL,ROOM_BRIDGE_TOKEN,ROOM_BRIDGE_KEY,GUEST_SESSION_KEY,GIPHY_WEB_API_KEY} = process.env;
const blob = BLOB_READ_WRITE_TOKEN ? blobStore(BLOB_READ_WRITE_TOKEN) : null;
const store = ROOM_BRIDGE_URL && ROOM_BRIDGE_TOKEN && ROOM_BRIDGE_KEY
  ? bridgeStore({origin:ROOM_BRIDGE_URL,serviceToken:ROOM_BRIDGE_TOKEN,key:ROOM_BRIDGE_KEY},blob)
  : blob;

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
    return handleRequest(request,{
      store, giphyWebApiKey:GIPHY_WEB_API_KEY,
      sessionKey:GUEST_SESSION_KEY || BLOB_READ_WRITE_TOKEN || ROOM_BRIDGE_KEY
    });
  }
};
