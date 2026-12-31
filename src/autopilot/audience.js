// Learning from real viewers, for later. SWITCHED OFF. Nothing in the app calls this, no account is connected, nothing is posted and no
// numbers are fetched. It is only the arithmetic, tried out with made-up numbers in test/audience.test.js, so that it is right on the day
// somebody wants it. Switching it on needs a yes of its own, see README.
//
// The points of the inspector (src/inspect/score.js) say how well a video is made. What viewers did is kept apart from them everywhere in
// here, and neither is ever counted as the other.
import { list } from '../production/words.js';

export const ON = false;

// ---------- What the platforms tell about somebody's own videos ----------
// Read on December 29, 2026. missing: what their official interfaces do not give, so nobody plans with it.
//   https://developers.google.com/youtube/analytics/metrics
//   https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights
//   https://developers.tiktok.com/docs/en/tiktok-api-v2-video-object
const YOUTUBE = { views: 'views', watched: 'estimatedMinutesWatched', kept: 'averageViewPercentage', moments: 'audienceWatchRatio', likes: 'likes', comments: 'comments', shares: 'shares', followers: 'subscribersGained', money: 'estimatedRevenue' };
export const PLATFORMS = {
  shorts: { name: 'YouTube Shorts', upright: true, gives: YOUTUBE, missing: ['saves'] },
  youtube: { name: 'YouTube, long videos', upright: false, gives: YOUTUBE, missing: ['saves'] },
  reels: { name: 'Instagram Reels', upright: true, gives: { views: 'views', watched: 'ig_reels_video_view_total_time', average: 'ig_reels_avg_watch_time', skipped: 'reels_skip_rate', likes: 'likes', comments: 'comments', shares: 'shares', saves: 'saved' }, missing: ['followers of one video', 'moments', 'money'] },
  tiktok: { name: 'TikTok', upright: true, gives: { views: 'view_count', likes: 'like_count', comments: 'comment_count', shares: 'share_count' }, missing: ['watched', 'kept', 'saves', 'followers of one video', 'money'] },
};

// ---------- How one video did ----------
// A post: { id, platform, account, at (when it was posted), arm: { mode, idea, way }, numbers: { views, kept, likes, comments, shares, saves },
// days (how many days after posting the numbers were read) }.
//
// Views alone say little: one platform shows a video to ten times as many people as another, and an account grows. So a video is only held
// against the ones that the same account posted on the same platform shortly before and after it, read at the same age. 0.5 is as usual, 1 is
// far better. A hit that goes around the world counts as "far better" and no more, or one lucky video would decide everything.
const AGE = 7; // days. Before that the numbers still move too much.
const NEAR = 10; // so many posts before and after count as the usual
const LEAST = 4; // with fewer there is no usual yet
const middle = (all) => { const s = [...all].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const engaged = ({ views, likes = 0, comments = 0, shares = 0, saves = 0 }) => (views > 0 ? (likes + 2 * comments + 3 * shares + 3 * saves) / views : null);
const against = (value, usual, double) => 1 / (1 + 2 ** (-2 * (value / usual > 0 ? Math.log2(value / usual) / Math.log2(double) : -4))); // twice as good as usual is about 0.8

export function outcomes(posts) {
  const ripe = posts.filter((p) => p.days >= AGE && p.numbers?.views >= 0);
  return ripe.map((p) => {
    const same = ripe.filter((o) => o !== p && o.platform === p.platform && o.account === p.account).sort((a, b) => Math.abs(new Date(a.at) - new Date(p.at)) - Math.abs(new Date(b.at) - new Date(p.at)));
    const near = [...same.filter((o) => new Date(o.at) < new Date(p.at)).slice(0, NEAR), ...same.filter((o) => new Date(o.at) >= new Date(p.at)).slice(0, NEAR)];
    if (near.length < LEAST) return { ...p, did: null, why: `Only ${near.length} other videos of this account on ${PLATFORMS[p.platform].name}, too few to know what is usual.` };
    const usual = (of) => { const all = near.map(of).filter((n) => n > 0); return all.length >= LEAST ? middle(all) : null; };
    const parts = [];
    const [views, kept, care] = [usual((o) => o.numbers.views), usual((o) => o.numbers.kept), usual((o) => engaged(o.numbers))];
    // How long people stay is about the video itself, so it counts most. Views are also luck.
    if (kept && p.numbers.kept >= 0) parts.push([against(p.numbers.kept, kept, 1.3), 3]);
    if (care && engaged(p.numbers) !== null) parts.push([against(engaged(p.numbers), care, 2), 1]);
    if (views) parts.push([against(p.numbers.views, views, 3), 2]);
    if (!parts.length) return { ...p, did: null, why: 'There are no numbers to hold it against.' };
    const did = parts.reduce((n, [x, w]) => n + x * w, 0) / parts.reduce((n, [, w]) => n + w, 0);
    return { ...p, did, hit: !!views && p.numbers.views > views * 10, usual: { views, kept } };
  });
}

// ---------- What works ----------
// An arm is one way of making videos: a kind of video, what it is about, and one creative choice. What is known about it is a chance to do
// better than usual, with how sure that is. It starts at what is known about its whole kind, because a new idea for a kind that works is a
// better bet than one for a kind that doesn't. Other platforms count a little, because people there are not the same.
const ELSEWHERE = 0.3;
const START = 2; // so many videos the first guess is worth
const name = ({ mode, idea, way }) => [mode, idea, way].filter(Boolean).join(' / ');
export function whatIsKnown(seen, platform) {
  const told = seen.filter((o) => o.did !== null && o.did !== undefined);
  const count = (some) => some.reduce((n, o) => { const w = o.platform === platform ? 1 : ELSEWHERE; return { good: n.good + w * o.did, all: n.all + w }; }, { good: 0, all: 0 });
  const everything = count(told);
  const first = (good, all, from) => (good + START * from) / (all + START);
  const usual = first(everything.good, everything.all, 0.5);
  const arms = new Map();
  for (const o of told) { const key = name(o.arm); if (!arms.has(key)) arms.set(key, { arm: o.arm, seen: [] }); arms.get(key).seen.push(o); }
  return [...arms.entries()].map(([key, { arm, seen: own }]) => {
    const kind = count(told.filter((o) => o.arm.mode === arm.mode && name(o.arm) !== key));
    const from = first(kind.good, kind.all, usual);
    const { good, all } = count(own);
    const [a, b] = [1 + START * from + good, 1 + START * (1 - from) + (all - good)];
    const better = chanceAbove(a, b, 0.5);
    const videos = own.filter((o) => o.platform === platform).length;
    const state = videos >= PROVEN.videos && better >= PROVEN.sure ? 'proven' : videos >= PROVEN.videos && better <= 1 - PROVEN.sure ? 'weak' : 'open';
    return { key, arm, videos, elsewhere: own.length - videos, share: a / (a + b), better, between: [atShare(a, b, 0.05), atShare(a, b, 0.95)], state, a, b };
  }).sort((x, y) => y.better - x.better);
}
const PROVEN = { videos: 5, sure: 0.9 };

// The chance that the real value lies above x, for a Beta(a, b). Added up in small steps, which is exact enough and easy to check.
const STEPS = 400;
const curve = (a, b) => { const at = Array.from({ length: STEPS }, (_, i) => (i + 0.5) / STEPS); const high = at.map((x) => (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x)); const top = Math.max(...high); return at.map((x, i) => [x, Math.exp(high[i] - top)]); };
export function chanceAbove(a, b, x) { const all = curve(a, b); return all.filter(([at]) => at > x).reduce((n, [, h]) => n + h, 0) / all.reduce((n, [, h]) => n + h, 0); }
export function atShare(a, b, share) { const all = curve(a, b); const sum = all.reduce((n, [, h]) => n + h, 0) * share; let so = 0; for (const [at, h] of all) { so += h; if (so >= sum) return at; } return 1; }

// ---------- What to make next ----------
// Most of what works, some of what is close to it, and a little that nobody has tried. Somebody can change the shares.
export const SHARES = { proven: 0.7, near: 0.2, new: 0.1 };
export const checkShares = (s) => { const all = Object.keys(SHARES).map((k) => Number(s?.[k])); if (all.some((n) => !(n >= 0 && n <= 1)) || Math.abs(all.reduce((a, b) => a + b, 0) - 1) > 0.001) throw Object.assign(new Error('The three shares have to make 100% together.'), { status: 400 }); return Object.fromEntries(Object.keys(SHARES).map((k, i) => [k, all[i]])); };
// Which of the three is furthest behind its share in the last videos. While nothing is proven yet, its share goes to the other two.
export function nextSort(last, shares = SHARES, { proven = true } = {}) {
  const want = proven ? shares : { proven: 0, near: shares.near + shares.proven / 2, new: shares.new + shares.proven / 2 };
  const of = last.slice(0, 20);
  return Object.keys(SHARES).filter((k) => want[k] > 0).map((k) => [k, want[k] * (of.length + 1) - of.filter((s) => s === k).length]).sort((x, y) => y[1] - x[1])[0][0];
}
// How far two arms are apart: one difference makes a variation of something that works.
export const apart = (x, y) => ['mode', 'idea', 'way'].filter((k) => (x[k] ?? null) !== (y[k] ?? null)).length;

// One of them by chance, and the better one is known to be, the more often it is taken (Thompson sampling). So what looks weak after two
// videos still gets another try, and what is weak after twenty doesn't. chance(): a number from 0 to 1.
export function pickOne(arms, chance = Math.random) {
  return arms.map((x) => ({ ...x, drawn: draw(x.a ?? 1 + START / 2, x.b ?? 1 + START / 2, chance) })).sort((x, y) => y.drawn - x.drawn)[0] ?? null;
}
const bell = (chance) => Math.sqrt(-2 * Math.log(1 - chance())) * Math.cos(2 * Math.PI * chance());
// Marsaglia and Tsang, 2000.
function gamma(k, chance) {
  if (k < 1) return gamma(k + 1, chance) * chance() ** (1 / k);
  const d = k - 1 / 3;
  for (;;) { const z = bell(chance); const v = (1 + z / Math.sqrt(9 * d)) ** 3; if (v > 0 && Math.log(1 - chance()) < (z * z) / 2 + d - d * v + d * Math.log(v)) return d * v; }
}
const draw = (a, b, chance) => { const [x, y] = [gamma(a, chance), gamma(b, chance)]; return x / (x + y); };

// seen: from outcomes(). could: other arms that could be made. last: the sorts of the last videos, newest first.
export function planNext({ seen, could = [], platform, last = [], shares = SHARES }, chance = Math.random) {
  const known = whatIsKnown(seen, platform);
  const proven = known.filter((x) => x.state === 'proven');
  const fresh = could.filter((arm) => !known.some((x) => x.key === name(arm))).map((arm) => ({ key: name(arm), arm, videos: 0 }));
  const open = known.filter((x) => x.state === 'open');
  const near = (x) => proven.some((p) => apart(p.arm, x.arm) === 1);
  const from = { proven, near: [...open, ...fresh].filter(near), new: [...fresh, ...open].filter((x) => !near(x)) };
  const wanted = nextSort(last, shares, { proven: proven.length > 0 });
  const sort = [wanted, 'near', 'new', 'proven'].find((k) => from[k].length);
  if (!sort) return null;
  const picked = pickOne(from[sort], chance);
  return { sort, wanted, arm: picked.arm, why: sort === 'proven' ? `Did better than usual in ${picked.videos} videos: ${percent(picked.share)}, somewhere from ${percent(picked.between[0])} to ${percent(picked.between[1])}.` : sort === 'near' ? `One thing different from ${list(proven.filter((p) => apart(p.arm, picked.arm) === 1).slice(0, 2).map((p) => `"${p.key}"`))}, which works.` : 'Nobody has tried this one enough to know.' };
}
const percent = (n) => `${Math.round(n * 100)}%`;

// ---------- Whether the app's own points say anything about viewers ----------
// By rank, from -1 to 1. Below twenty videos there is no answer. Whatever comes out, the points stay points for how well a video is made.
const ENOUGH = 20;
export function pointsAndViewers(pairs) {
  const all = pairs.filter((p) => Number.isFinite(p.points) && Number.isFinite(p.did));
  if (all.length < ENOUGH) return { videos: all.length, same: null, text: `Too few videos to say whether the points have anything to do with viewers (${all.length} of ${ENOUGH}).` };
  const rank = (of) => { const s = all.map(of); const sorted = [...s].sort((a, b) => a - b); return s.map((v) => (sorted.indexOf(v) + sorted.lastIndexOf(v)) / 2); };
  const [x, y] = [rank((p) => p.points), rank((p) => p.did)];
  const mean = (all.length - 1) / 2;
  const sum = (f) => x.reduce((n, _, i) => n + f(i), 0);
  const same = sum((i) => (x[i] - mean) * (y[i] - mean)) / (Math.sqrt(sum((i) => (x[i] - mean) ** 2) * sum((i) => (y[i] - mean) ** 2)) || 1);
  const unsure = 1.64 / Math.sqrt(all.length - 1); // nine of ten times chance alone stays inside of this
  return { videos: all.length, same, text: Math.abs(same) < unsure ? 'So far the points say nothing about how many people watch.' : same > 0 ? 'Videos with more points also did better with viewers so far.' : 'Videos with more points did worse with viewers so far.' };
}
