// Recognises the videos our player can follow. Pure and free of imports, so the website keeps an identical copy.
const YOUTUBE = /^(www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com)$/;
const NOT_A_VIDEO = ['videoseries', 'live_stream']; // reserved words in YouTube addresses that look like a video ID

/** Returns { provider: 'youtube' | 'vimeo', id, hash } or null. hash is only set for unlisted Vimeo videos. */
export function parseVideoLink(link) {
  let url;
  try { url = new URL(link); } catch { return null; }
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  if (url.hostname === 'youtu.be' || YOUTUBE.test(url.hostname)) {
    const id = url.hostname === 'youtu.be' ? parts[0]
      : parts[0] === 'watch' ? url.searchParams.get('v')
        : ['shorts', 'live', 'embed', 'v'].includes(parts[0]) ? parts[1] : null;
    return /^[\w-]{11}$/.test(id ?? '') && !NOT_A_VIDEO.includes(id) ? { provider: 'youtube', id, hash: null } : null;
  }
  const page = /^(www\.)?vimeo\.com$/.test(url.hostname);
  if (!page && url.hostname !== 'player.vimeo.com') return null;
  const path = parts.join('/');
  const found = page
    ? /^(\d+)(?:\/([\da-z]+))?$/i.exec(path) ?? /^(?:manage\/videos|channels\/[^/]+|groups\/[^/]+\/videos|(?:album|showcase)\/\d+\/video|ondemand\/[^/]+)\/(\d+)(?:\/([\da-z]+))?$/i.exec(path)
    : /^video\/(\d+)$/.exec(path);
  if (!found) return null;
  const hash = found[2] ?? url.searchParams.get('h');
  return { provider: 'vimeo', id: found[1], hash: /^[\da-z]{6,40}$/i.test(hash ?? '') ? hash : null };
}
