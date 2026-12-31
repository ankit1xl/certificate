// Which parts of a video were really played, as [from, to] pairs in seconds.
export function merge(ranges) {
  const out = [];
  for (const [from, to] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to); else if (to > from) out.push([from, to]);
  }
  return out;
}
/** What is in a but not in b. */
export function subtract(a, b) {
  let left = merge(a);
  for (const [from, to] of merge(b)) left = left.flatMap(([x, y]) => (to <= x || from >= y ? [[x, y]] : [[x, from], [to, y]].filter(([p, q]) => q > p)));
  return left;
}
export const covered = (ranges) => merge(ranges).reduce((sum, [from, to]) => sum + to - from, 0);
export const percentOf = (ranges, duration) => (duration > 0 ? Math.min(100, Math.floor((covered(ranges) / duration) * 100)) : 0);

/** The first second not watched yet. A nearly complete video starts at the beginning again. */
export function resumeAt(ranges, duration) {
  const next = subtract([[0, duration || Infinity]], ranges).find(([from, to]) => to - from > 2)?.[0] ?? 0;
  return duration && next > duration - 5 ? 0 : next;
}

/** Turns the times a player reports into ranges. A jump is not counted: time cannot pass faster than twice the clock. */
export function createWatch(known = []) {
  let ranges = merge(known); let last = null; let at = 0; let on = false;
  return {
    /** Times that arrive while nothing plays are only the viewer moving around. */
    playing(now) { on = now; if (!on) last = null; },
    time(seconds, now = Date.now()) {
      if (!on) return;
      if (last !== null && seconds > last && seconds - last <= ((now - at) / 1000) * 2 + 1) ranges = merge([...ranges, [last, seconds]]);
      last = seconds; at = now;
    },
    get ranges() { return ranges; },
    /** Whole seconds the server does not have yet. */
    unsent: (saved) => subtract(ranges, saved).map(([a, b]) => [Math.round(a), Math.round(b)]).filter(([a, b]) => b > a),
  };
}
