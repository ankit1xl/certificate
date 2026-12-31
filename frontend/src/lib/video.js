// Players for the videos that videoLink.js recognises.
export const PROVIDER = { youtube: 'YouTube', vimeo: 'Vimeo' };
const ORIGIN = { youtube: 'https://www.youtube-nocookie.com', vimeo: 'https://player.vimeo.com' };

export function playerSrc({ provider, id, hash }, start = 0) {
  const from = Math.max(0, Math.floor(start));
  if (provider === 'youtube') return `${ORIGIN.youtube}/embed/${id}?${new URLSearchParams({ enablejsapi: 1, playsinline: 1, rel: 0, origin: location.origin, ...(from ? { start: from } : {}) })}`;
  return `${ORIGIN.vimeo}/video/${id}?${new URLSearchParams({ dnt: 1, ...(hash ? { h: hash } : {}) })}${from ? `#t=${from}s` : ''}`;
}

const youtube = (send, on) => {
  const state = (s) => { if (typeof s === 'number') on.playing?.(s === 1); };
  return {
    hello: () => send(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' })),
    start: () => ['onStateChange', 'onError'].forEach((name) => send(JSON.stringify({ event: 'command', func: 'addEventListener', args: [name], id: 1, channel: 'widget' }))),
    read({ event, info }) {
      if (event === 'onError') on.error?.();
      else if (event === 'onStateChange') state(info);
      else if (info && typeof info === 'object') {
        if (info.duration > 0) on.duration?.(info.duration);
        // The time comes first, so the last moment before a pause still counts.
        if (typeof info.currentTime === 'number') on.time?.(info.currentTime);
        state(info.playerState);
      }
    },
  };
};
const vimeo = (send, on) => ({
  hello: () => send({ method: 'ping' }),
  start: () => {
    for (const value of ['play', 'playing', 'timeupdate', 'pause', 'ended', 'bufferstart', 'error']) send({ method: 'addEventListener', value });
    send({ method: 'getDuration' });
  },
  read({ event, method, value, data }) {
    if (method === 'getDuration' && value > 0) on.duration?.(value);
    if (data?.duration > 0) on.duration?.(data.duration);
    if (event === 'timeupdate') { on.playing?.(true); on.time?.(data.seconds); }
    if (event === 'pause' || event === 'ended') { if (typeof data?.seconds === 'number') on.time?.(data.seconds); on.playing?.(false); }
    if (event === 'bufferstart') on.playing?.(false);
    // Vimeo also reports refused commands as errors. Only those without a method are about the video itself.
    if (event === 'error' && !data?.method) on.error?.();
  },
});

/**
 * Listens to a player in an iframe through postMessage, so no script of theirs runs on our page.
 * on: { ready, playing(boolean), time(seconds), duration(seconds), error }. Returns a function that stops listening.
 */
export function connectPlayer(iframe, provider, on) {
  // Sent to any origin on purpose: a frame that is still loading or blocked has another one, and nothing in these messages is private.
  const send = (message) => iframe.contentWindow?.postMessage(message, '*');
  const player = (provider === 'youtube' ? youtube : vimeo)(send, on);
  let ready = false;
  const receive = (e) => {
    if (e.source !== iframe.contentWindow || e.origin !== ORIGIN[provider]) return;
    let message = e.data;
    if (typeof message === 'string') { try { message = JSON.parse(message); } catch { return; } }
    if (!message || typeof message !== 'object') return;
    if (!ready) { ready = true; clearInterval(timer); player.start(); on.ready?.(); }
    player.read(message);
  };
  window.addEventListener('message', receive);
  const timer = setInterval(player.hello, 400);
  return () => { clearInterval(timer); window.removeEventListener('message', receive); };
}
