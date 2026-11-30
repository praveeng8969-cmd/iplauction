import { del, get, head, put, BlobPreconditionFailedError, BlobError } from '@vercel/blob';

export function blobStore(token) {
  const pathname = code => 'rooms/' + code + '.json';
  const options = {access:'private',token};
  const stickerPath = (code,id) => 'stickers/' + code + '/' + id;
  return {
    async putSticker(code,id,type,bytes) {
      await put(stickerPath(code,id),bytes,{...options,contentType:type,allowOverwrite:false});
    },
    async getSticker(code,id) {
      const result = await get(stickerPath(code,id),options);
      return result?.statusCode === 200 ? {body:result.stream,type:result.blob.contentType} : null;
    },
    async deleteSticker(code,id) {
      await del(stickerPath(code,id),{token});
    },
    async create(code,room) {
      try {
        await put(pathname(code),JSON.stringify(room),{...options,contentType:'application/octet-stream',allowOverwrite:false});
        return true;
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError || (error instanceof BlobError && /already exists/i.test(error.message))) return false;
        throw error;
      }
    },
    async load(code) {
      const path = pathname(code);
      const result = await get(path,{...options,useCache:false,abortSignal:AbortSignal.timeout(2500),headers:{'accept-encoding':'identity'}});
      if (!result || result.statusCode === 404) return null;
      if (result.statusCode !== 200) throw new Error('Could not read room');
      const room = await new Response(result.stream).json();
      let etag = result.blob.etag;
      if (etag.startsWith('W/') || result.headers.get('content-encoding')) {
        // HTTP compression can change the response ETag. Confirm it still represents
        // the current object before using the storage ETag for a conditional write.
        const metadata = await head(path,{token});
        const identity = value => value.replace(/^W\//,'').replace(/-(br|gzip|deflate|zstd)"$/,'"');
        if (identity(etag) === identity(metadata.etag)) etag = metadata.etag;
      }
      return {room,version:room.revision,etag};
    },
    async save(code,room,record) {
      if (!record.etag) throw new Error('Room version unavailable');
      try {
        await put(pathname(code),JSON.stringify(room),{...options,contentType:'application/octet-stream',allowOverwrite:true,ifMatch:record.etag});
        return true;
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError) return false;
        throw error;
      }
    }
  };
}
