export const stickers = {
  laugh:['😂','Can’t stop laughing'],
  skull:['💀','I’m done'],
  clown:['🤡','Clown move'],
  goat:['🐐','GOAT pick'],
  fire:['🔥','That was fire'],
  money:['🤑','Big spender'],
  shock:['😱','What a bid'],
  salute:['🫡','Respect'],
  popcorn:['🍿','Watching the drama'],
  stare:['👀','I saw that'],
  facepalm:['🤦','What were you thinking?'],
  heartbreak:['💔','Lost the bid']
};
export const stickerLimit = 512 * 1024;

export const giphyIdPattern = /^[A-Za-z0-9]{5,64}$/;
export function giphyIdFromLink(value) {
  let url;
  try { url = new URL(value.trim()); } catch { return null; }
  if (url.protocol !== 'https:') return null;
  const path = url.pathname.split('/').filter(Boolean);
  let id;
  if (['giphy.com','www.giphy.com'].includes(url.hostname)) {
    if (!['gifs','stickers','embed'].includes(path[0])) return null;
    id = path[1]?.split('-').at(-1);
  } else if (/^media\d*\.giphy\.com$/.test(url.hostname)) {
    id = path[path.indexOf('media')+1];
    if (!path.includes('media')) return null;
  }
  return id && giphyIdPattern.test(id) ? id : null;
}
