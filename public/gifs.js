import { giphyIdPattern } from './stickers.js';

const reactions = [
  ['WEgXSM1SA28qVsjY9d','Virat Kohli celebrates','cricket ipl rcb win happy dance cheer'],
  ['0Fph9Y8AzwP2D4uMZ2','Make it rain','cash money bid expensive auction wallet'],
  ['SB06ahyhNWLIVdI9Oe','Rohit Sharma in shock','cricket ipl mi surprise shocked outbid wow'],
  ['aDgHPjCUb37h27gwQT','Laughing with popcorn','funny laugh watching drama meme'],
  ['vXZFHrcaq67yec8P1h','KL Rahul celebrates','cricket ipl happy win cheer'],
  ['XAF2ytc6xeAsf90jID','Surprised at the party','what shock confused wow celebrate'],
  ['fTajeyAusMPoJqpFOZ','Happy Virat Kohli','cricket ipl india team win celebration'],
  ['xjJ58r26O9GoOMJUGV','King Kohli','cricket ipl india rcb virat'],
  ['YZk6Nky9xCuTckynaF','Virat Kohli reaction','cricket ipl india rcb virat'],
  ['qcMgzz3kFTEUDWNK4P','Watching with popcorn','meme drama watching reaction'],
  ['UrsOTbx6xh20IXChwR','Popcorn reaction','drama suspense watching gaming playstation']
];

export function gifMedia(id, rendition = 'giphy.gif') {
  return 'https://media.giphy.com/media/' + id + '/' + rendition;
}

export function featuredGifs(query = '', still = false) {
  const words = (query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  return reactions.filter(([,title,tags]) => words.every(word => (title + ' ' + tags).toLowerCase().includes(word)))
    .map(([id,title]) => ({id,title,preview:gifMedia(id,still ? '200w_s.gif' : '200w.webp')}));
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
