import { get, put, BlobPreconditionFailedError, BlobError } from '@vercel/blob';

export function blobStore(token) {
  const pathname = code => 'rooms/' + code + '.json';
  const options = {access:'private',token};
  return {
    async create(code,room) {
      try {
        await put(pathname(code),JSON.stringify(room),{...options,contentType:'application/json',allowOverwrite:false});
        return true;
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError || (error instanceof BlobError && /already exists/i.test(error.message))) return false;
        throw error;
      }
    },
    async load(code) {
      const result = await get(pathname(code),{...options,useCache:false});
      if (!result || result.statusCode === 404) return null;
      if (result.statusCode !== 200) throw new Error('Could not read room');
      const room = await new Response(result.stream).json();
      return {room,version:room.revision,etag:result.blob.etag};
    },
    async save(code,room,record) {
      if (!record.etag) throw new Error('Room version unavailable');
      try {
        await put(pathname(code),JSON.stringify(room),{...options,contentType:'application/json',allowOverwrite:true,ifMatch:record.etag});
        return true;
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError) return false;
        throw error;
      }
    }
  };
}
