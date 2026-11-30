export function bridgeStore(config,legacy) {
  const {origin,serviceToken,key} = config;
  const failures = new Map();
  const base = new URL('/storage/rooms/',origin);
  async function send(path,method='GET',body,extra={}) {
    return fetch(new URL(path,base),{
      method, body,
      headers:{'OAI-Sites-Authorization':'Bearer '+serviceToken,'x-room-bridge-key':key,...extra},
      cache:'no-store', redirect:'error',signal:AbortSignal.timeout(6500)
    });
  }
  async function load(code) {
    const response = await send(code);
    if (response.status===404) return null;
    requireOK(response);
    return response.json();
  }
  function requireOK(response) {
    if (!response.ok) throw new Error('Room storage returned HTTP '+response.status);
  }
  async function create(code,room) {
    const response=await send(code,'POST',JSON.stringify(room),{'Content-Type':'application/json'});
    if (response.status===409) return false;
    requireOK(response);
    return true;
  }
  const media=(code,id) => code+'/stickers/'+id;
  return {
    create,
    async load(code) {
      const current=await load(code);
      if (current || !legacy || (failures.get(code) ?? 0)>Date.now()) return current;
      let old;
      try { old=await legacy.load(code); }
      catch {
        if (failures.size>500) failures.clear();
        failures.set(code,Date.now()+60000);
        return null;
      }
      if (!old) return null;
      await create(code,old.room);
      return load(code);
    },
    async save(code,room,record) {
      const response=await send(code,'PUT',JSON.stringify(room),{
        'Content-Type':'application/json','x-room-version':String(record.version)
      });
      if (response.status===409) return false;
      requireOK(response);
      return true;
    },
    async putSticker(code,id,type,bytes) {
      requireOK(await send(media(code,id),'PUT',bytes,{'Content-Type':type}));
    },
    async getSticker(code,id) {
      const response=await send(media(code,id));
      if (response.status===404) return legacy ? legacy.getSticker(code,id).catch(()=>null) : null;
      requireOK(response);
      return {body:response.body,type:response.headers.get('content-type')};
    },
    async deleteSticker(code,id) {
      requireOK(await send(media(code,id),'DELETE'));
    }
  };
}
