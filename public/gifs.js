import { giphyIdPattern } from './stickers.js';

import { featuredCollections } from './gif-collections.js';

export const gifCategories = Object.keys(featuredCollections);
export const separateGifPacks = new Set(['Dark Humor','After Dark']);
const featured = [];
// Rotate through categories so the first page contains a mix of GIFs.
const collectionSize = Math.max(...Object.values(featuredCollections).map(list => list.length));
for (let i = 0; i < collectionSize; i++) {
  for (const category of gifCategories) {
    const entry = featuredCollections[category][i];
    if (entry) featured.push([category,...entry]);
  }
}
const normalize = text => text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'');

export function gifMedia(id, rendition = 'giphy.gif') {
  return 'https://media.giphy.com/media/' + id + '/' + rendition;
}

export function featuredGifs(query = '', still = false, category = '') {
  const words = normalize(query).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return featured.filter(([group,,title,tags]) => {
    if (category ? category !== group : separateGifPacks.has(group)) return false;
    const searchable = normalize([group,title,tags].join(' '));
    return words.every(word => searchable.includes(word));
  }).map(([,id,title]) => ({id,title,preview:gifMedia(id,still ? '200w_s.gif' : '200w.webp')}));
}

export function giphySearchResults(items, still = false) {
  if (!Array.isArray(items)) return [];
  return items.flatMap(item => {
    const {id,title,images} = item ?? {};
    if (typeof id !== 'string' || !giphyIdPattern.test(id)) return [];
    const preview = still ? images?.fixed_width_still?.url : images?.fixed_width?.webp || images?.fixed_width?.url;
    if (typeof preview !== 'string') return [];
    try {
      const url = new URL(preview);
      if (url.protocol !== 'https:' || !/^media\d*\.giphy\.com$/.test(url.hostname)) return [];
    } catch { return []; }
    return [{id,title:typeof title === 'string' && title.trim() ? title : 'GIPHY reaction',preview}];
  });
}
