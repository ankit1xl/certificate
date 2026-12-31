import { parseVideoLink } from './videoLink.js';

// Every rule about finishing a lesson. Pure: no database, and the time is always passed in.
export const NEEDED_PERCENT = 90;
export const QUIZ_WAIT_SECONDS = 60;
export const MAX_REPORT_RANGES = 60;
const MAX_STORED_RANGES = 500;
const MAX_SPEED = 2;
const SPARE_SECONDS = 5;
const WORDS_PER_MINUTE = 200;
const SHORTEST_VIDEO = 5;
export const LONGEST_VIDEO = 24 * 3600;

const secondsSince = (at, now) => Math.max(0, (now - new Date(at)) / 1000);
const covered = (ranges) => ranges.reduce((sum, [from, to]) => sum + to - from, 0);
const videoKey = (embed) => `${embed.provider}:${embed.id}`;

/** What a lesson asks for. video: the parsed link, reading: seconds, auto: it finishes by itself. */
export function requirements(material, learning) {
  const quiz = Boolean(material.quiz?.length);
  const video = material.type === 'video' && learning?.trackVideos ? parseVideoLink(material.url) : null;
  const words = material.body?.trim().split(/\s+/).length ?? 0;
  const reading = material.type === 'text' && learning?.readingTime && !quiz
    ? Math.min(600, Math.max(15, Math.ceil((words / WORDS_PER_MINUTE) * 60))) : null;
  return { video, quiz, reading, auto: Boolean(video || quiz) };
}
/** Un-ticking exists only where nothing had to be proven and nothing depends on it. */
export const canUndo = (material, learning) => {
  const needs = requirements(material, learning);
  return !needs.auto && !needs.reading && !learning?.inOrder;
};

/** The questions a pass belongs to. Corrected wording keeps the pass; added or replaced questions have to be answered. */
export const quizKey = (material) => material.quiz.map((q) => String(q._id)).sort().join();
export const quizPassed = (material, progress) => Boolean(progress?.quizPassedAt) && progress.quizKey === quizKey(material);
/** Names of the lessons whose video would be tracked without a known length. The student's browser must not decide how long a video is. */
export const videosWithoutLength = ({ materials, learning }) => materials.filter((m) => requirements(m, learning).video && !m.durationSeconds).map((m) => m.title);

/** What was watched of this very video. Nothing carries over when the link of the lesson is changed to another video. */
function watched(material, embed, progress) {
  const same = progress?.videoKey === videoKey(embed);
  return { ranges: (same && progress.ranges) || [], durationSeconds: material.durationSeconds ?? (same ? progress.durationSeconds : null) ?? null };
}

/** The state shown to the student. waitsFor: number of the earlier lesson that must be finished first, or null. */
export function lessonState(material, { learning, done, waitsFor = null, progress, now }) {
  const needs = requirements(material, learning);
  const locked = !done && Boolean(waitsFor);
  const state = { done, locked, manual: !needs.auto, canUndo: done && canUndo(material, learning), video: null, reading: null, quiz: null, open: [] };
  if (needs.video) {
    const { ranges, durationSeconds } = watched(material, needs.video, progress);
    const watchedPercent = durationSeconds ? Math.min(100, Math.floor((covered(ranges) * 100) / durationSeconds)) : 0;
    state.video = { watchedPercent, neededPercent: NEEDED_PERCENT, ranges, durationSeconds };
    if (watchedPercent < NEEDED_PERCENT) state.open.push(`Watch at least ${NEEDED_PERCENT}% of the video (${watchedPercent}% so far)`);
  }
  if (needs.reading) {
    const openedAt = progress?.openedAt ?? null;
    const remainingSeconds = done ? 0 : openedAt ? Math.max(0, Math.ceil(needs.reading - secondsSince(openedAt, now))) : needs.reading;
    state.reading = { requiredSeconds: needs.reading, openedAt, remainingSeconds };
    if (remainingSeconds) state.open.push(`Keep reading for ${remainingSeconds} more ${remainingSeconds === 1 ? 'second' : 'seconds'}`);
  }
  if (needs.quiz) {
    const passed = quizPassed(material, progress);
    state.quiz = {
      passed, retryInSeconds: passed ? 0 : retryIn(progress, now),
      questions: locked ? [] : material.quiz.map(({ _id, text, options }) => ({ _id, text, options: [...options] })),
    };
    if (!passed) state.open.push('Answer every quiz question correctly');
  }
  if (done) state.open = [];
  if (locked) state.open = [`Finish lesson ${waitsFor} first`];
  return state;
}
export const retryIn = (progress, now) => (progress?.quizFailedAt ? Math.ceil(Math.max(0, QUIZ_WAIT_SECONDS - secondsSince(progress.quizFailedAt, now))) : 0);

/** The states of all lessons in order. doneIds: Set of ID strings, progress: Map from lesson ID to its LessonProgress. */
export function lessonStates(course, doneIds, progress, now) {
  let waitsFor = null;
  return course.materials.map((m, i) => {
    const id = String(m._id); const done = doneIds.has(id);
    const state = lessonState(m, { learning: course.learning, done, waitsFor, progress: progress.get(id), now });
    if (!done && course.learning?.inOrder) waitsFor ??= i + 1;
    return state;
  });
}
/** Finishes by itself: something was required and nothing is left to prove. */
export const finishesNow = (state) => !state.done && !state.locked && !state.manual && !state.open.length;
/** IDs of the lessons that finish by themselves under the present rules, including those that open in turn. */
export function finishable(course, doneIds, progress, now) {
  const done = new Set(doneIds); const found = [];
  for (;;) {
    const states = lessonStates(course, done, progress, now);
    const ids = course.materials.filter((_, i) => finishesNow(states[i])).map((m) => String(m._id));
    if (!ids.length) return found;
    for (const id of ids) { done.add(id); found.push(id); }
  }
}

/** The lesson as a student may see it. Built field by field, so nothing new can slip through. */
export function studentLesson(material, state) {
  const { _id, title, type, url, body } = material;
  const embed = type === 'video' ? parseVideoLink(url) : null;
  return { _id, title, type, ...(!state.locked && { ...(url && { url }), ...(body && { body }), ...(embed && { embed }) }), state };
}

/** Whole seconds inside the video, sorted and joined. Rounding both ends alike keeps neighbouring reports without a gap. */
export function mergeRanges(ranges, duration) {
  const inside = (x) => Math.min(duration, Math.max(0, Math.round(x)));
  const merged = [];
  for (const [from, to] of ranges.map((r) => r.map(inside)).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else merged.push([from, to]);
  }
  return merged;
}
/** The parts of `ranges` that are not in `known`. Both are merged lists. */
function newParts(ranges, known) {
  const parts = [];
  for (const [start, to] of ranges) {
    let from = start;
    for (const [a, b] of known) {
      if (b <= from || a >= to) continue;
      if (a > from) parts.push([from, a]);
      from = Math.max(from, b);
    }
    if (from < to) parts.push([from, to]);
  }
  return parts;
}

/**
 * What a watch report changes in the stored progress, or null for nothing.
 * New seconds may not exceed the time passed since the last credited report x 2 + 5. The spare 5 seconds refill with
 * time: creditedAt moves up to 2.5 seconds ahead when they are used, so a burst of small reports earns nothing extra.
 */
export function creditWatch(material, progress, report, now) {
  const embed = parseVideoLink(material.url);
  const key = videoKey(embed);
  const { ranges: known } = watched(material, embed, progress);
  const stored = progress?.videoKey === key ? progress.durationSeconds ?? 0 : 0;
  const plausible = report.durationSeconds >= SHORTEST_VIDEO && report.durationSeconds <= LONGEST_VIDEO ? Math.floor(report.durationSeconds) : 0;
  // A student's figure can grow but never shrink, or a short one would make the rest of the video optional.
  const reported = Math.max(stored, plausible);
  const duration = material.durationSeconds ?? reported;
  if (!duration) return null;

  const base = progress?.creditedAt ?? progress?.openedAt ?? now;
  let left = Math.floor(((now - new Date(base)) / 1000) * MAX_SPEED + SPARE_SECONDS);
  let ranges = known; let credited = 0;
  for (const [from, to] of newParts(mergeRanges(report.ranges, duration), known)) {
    if (left <= 0) break;
    const end = Math.min(to, from + left);
    const next = mergeRanges([...ranges, [from, end]], duration);
    if (next.length > MAX_STORED_RANGES) continue;
    ranges = next; left -= end - from; credited += end - from;
  }
  if (!credited && reported === stored && progress?.videoKey === key) return null;
  return {
    videoKey: key, ranges, durationSeconds: reported || undefined,
    ...(credited && { creditedAt: new Date(now.getTime() + ((SPARE_SECONDS - Math.min(SPARE_SECONDS, left)) / MAX_SPEED) * 1000) }),
  };
}

/** Number of right answers, or null unless every question is answered exactly once with one of its options. */
export function gradeQuiz(quiz, answers) {
  const chosen = new Map(answers.map((a) => [String(a.question), a.option]));
  if (answers.length !== quiz.length || chosen.size !== quiz.length) return null;
  if (!quiz.every((q) => chosen.get(String(q._id)) < q.options.length)) return null;
  return quiz.filter((q) => chosen.get(String(q._id)) === q.correctIndex).length;
}
