// Meetings: what can happen between the viewer and whoever is in the library, ready to be put into a scene. The Autopilot makes its videos out of
// them, and the scene builder can offer the same ones. Only numbers and words, no page and no server.
//
// Nobody has to do more than their file can. A flat picture never walks, because it would slide, so there the viewer goes. Whoever has no
// movement for waving doesn't wave, and a face only changes when it can. A flat picture looks at the viewer when somebody has marked its eyes, see eyes.js.
//
// Every meeting has two shots: one from further away, in which it happens, and one from close by, in which the face is seen. The first line of the
// viewer asks something, and what happens then answers it.
import { cropOf, focal, RAD } from './moves.js';
import { usualActs, VIEW, widthOf } from './plan.js';

const ASPECT = 9 / 16;
const round = (v) => Math.round(v * 100) / 100;

// What a file can do: { flat, stand, walk, wave, kneel, reach, rolls, looks, feels }. asset: from the kit of a video.
export function skillsOf(asset) {
  const figure = asset?.kind === 'model' ? asset.figure : null;
  const called = (what) => figure?.clips?.find((c) => what.test(c.label ?? c.name))?.name;
  const taught = (name) => (figure?.moves?.includes(name) ? name : undefined);
  const { clip: stand, walk } = figure ? usualActs(figure) : {};
  return {
    flat: !figure, busy: !figure && ((asset?.frames ?? 1) > 1 || !!asset?.seconds), stand, walk,
    wave: called(/\bwav(e|es|ing)\b/i) ?? taught('Waves goodbye'), kneel: taught('Kneels down') ?? called(/\bkneel/i), reach: called(/\breach/i) ?? taught('Reaches forward'),
    rolls: !!(asset?.wheels?.length || figure?.can?.roll), looks: figure ? !!figure.can?.look : asset?.kind === 'picture' && !!asset.eyes?.length, feels: !!figure?.can?.feelings,
  };
}

// ---------- Where they stand ----------
// A picture that has only few points has to stay further away, or it would get soft.
const sharp = ({ tall, view, points }) => (points ? (focal(view) * tall * 1920) / (points * 1.45) : 0);
// So close that somebody this tall fills the picture from the knees up, or a vehicle from one end to the other. room: more of it for an arm that waves.
const near = (me, room = 1) => round(Math.max(0.6, Math.min(2.4, (focal(me.view) * me.tall * room) / 1.1), (focal(me.view) * me.wide * room) / ASPECT / 0.8, sharp(me)));
// Something beside them that would get soft there stands a little further back, at the same spot of the picture. go: how far the viewer walks up to it.
const beside = (other, { side, far }, go = 0) => { const back = round(Math.max(far, sharp(other) + go)); return { keys: [{ t: 0, side: round((side * (back - go)) / (far - go)), far: back }] }; };
// The viewer goes down to a small character, or its head would be at the lower edge: a little from further away, and from close by to its eyes.
const lower = ({ tall, view }, by) => { const eye = round(Math.max(0.3, tall * by)); return tall < 1.45 && eye < view.eye ? { view: { eye } } : {}; };
// Half of what the viewer sees from one side to the other, in degrees, and how far to the side somebody has to stand to be out of it.
const half = (view) => Math.atan((0.5 * ASPECT) / focal(view)) / RAD;
const outside = (far, { wide, view }) => round((0.5 * ASPECT * far) / focal(view) + wide / 2 + 0.25);
const calmly = ({ tall }) => 0.75 * tall; // metres in a second, for somebody this tall
const feeling = ({ feels }, which, much = 0.85) => (feels ? { feeling: { [which]: much } } : {});
const seesMe = (skills) => (skills.looks ? { watch: true } : {});
const then = (...all) => { const some = all.filter((a) => a && Object.keys(a).length > 1); return some.length ? { then: some } : {}; };
const breath = { kind: 'breath', much: 1 };
// A flat picture that moves a little is somebody who breathes, and one that doesn't is a photo.
const alive = ({ flat, busy }) => (flat && !busy ? { sway: { much: 1.2, every: 4 } } : {});
// The eyes of a flat picture: at the viewer from the moment on in which somebody else would turn the head, and before that to one side. away: which one,
// -1 for the left one in the picture.
function glances({ looks }, { watch, then: later = [] }, away) {
  if (!looks) return {};
  const sees = watch ? 0 : later.find((x) => x.watch)?.t;
  if (sees === undefined) return { eyes: { blinks: true } };
  return { eyes: { blinks: true, keys: [...(sees && away ? [{ t: 0, x: round(0.8 * away), y: 0.15 }] : []), { t: sees, x: 0, y: 0 }] } };
}
// Who goes on standing or kneeling while only the face changes has to be told so, because every moment says all that is done from then on.
function acts(skills, { then: later, ...does }, away = 0) {
  if (skills.flat) return glances(skills, { ...does, then: later }, away);
  let clip = does.clip ?? skills.stand;
  return { acts: { ...(clip && { clip }), ...does, ...(later && { then: later.map((x) => { clip = x.clip ?? clip; return { ...x, ...(clip && { clip }) }; }) }) } };
}

// The second shot: right in front of the viewer. says what they do there: 'wave', 'reach' or nothing.
function close(me, { does = null, facing = 0, feels = 'happy', seconds = 3 } = {}) {
  const { skills: s, side } = me;
  const clip = does && s[does];
  const far = near(me, clip && does === 'wave' ? 1.3 : 1);
  return {
    seconds, camera: breath, ...lower(me, 0.97),
    star: { keys: [{ t: 0, side: round(side * 0.04 * far), far }], look: { facing }, ...alive(s), ...acts(s, { ...seesMe(s), ...feeling(s, feels), ...then(clip && { t: 0.5, clip, ...seesMe(s), ...feeling(s, feels) }, clip && does === 'wave' && { t: 2.1, clip: s.stand, ...seesMe(s), ...feeling(s, feels) }) }) },
  };
}

// The same with both of them down on the ground: whoever kneels there, the thing beside them, and the viewer, whose eyes are as low as theirs.
function down(me, other) {
  const { skills: s, side, tall, view } = me;
  const eye = round(0.6 * tall);
  const apart = me.wide / 2 + other.wide / 2 + 0.15;
  const far = round(Math.max((focal(view) * eye) / Math.max(0.2, 0.96 - view.horizon), (focal(view) * (me.wide + other.wide + 0.15)) / ASPECT / 0.9));
  return { seconds: 3, camera: breath, view: { eye }, star: { keys: [{ t: 0, side: round((-side * apart) / 2), far }], look: { facing: side * 25 }, ...acts(s, { clip: s.kneel, ...seesMe(s), ...then({ t: 0.6, ...seesMe(s), ...feeling(s, 'happy') }) }) }, other: beside(other, { side: (side * apart) / 2, far: far - 0.1 }) };
}

// ---------- The meetings ----------
// says({ N, M }): the idea in one sentence. N is whoever plays, and M is somebody or something else in it. shows({ N, M }): the same for each shot, as
// somebody would tell it who has seen them. words: what the viewer says in the first shot and in the second one. fits: the words of an idea that mean this.
// can(skills, other): whether these files can do it. with: 'prop' or 'character' when it needs a second one.
// shots(me, other): me and other are { skills, tall, wide, view, side, turns }, and side is 1 or -1, so the same meeting can also happen the other way around.
export const MEETINGS = {
  comes: {
    name: 'Comes up to you', says: ({ N }) => `${N} sees me from far away and walks straight up to me.`,
    shows: ({ N, M }) => [`${N} sees you from far away and walks up to you.`, `${N} stands right in front of you.`],
    fits: /\b(come|walk|run|step|stroll|rush|hurr)(s|es|ies|ing)?\b[^.]{0,24}\b(to|towards?) (me|us|you|the (camera|viewer))\b|\bcom(es|ing) (closer|over|home|back)\b|\barriv|\bapproach/i,
    words: [['Wait. Is that you?', 'I thought you forgot me.'], ['Who is that over there?', 'You came all this way for me?'], ['Hey. Do I know you?', 'Oh no. It really is you.']],
    can: (s) => !!s.walk,
    shots(me) {
      const { skills: s, side } = me;
      const stops = round(near(me) + 0.7);
      const goes = 3.3 * calmly(me);
      return [{ seconds: 5, camera: breath, star: { keys: [{ t: 0.9, side: round(side * 0.09 * (stops + goes)), far: round(stops + goes) }, { t: 4.2, side: round(side * 0.1), far: stops }], ...acts(s, { walk: s.walk, turns: true, ...seesMe(s), ...then({ t: 0.6, ...seesMe(s), ...feeling(s, 'surprised', 0.6) }, { t: 2.6, ...seesMe(s), ...feeling(s, 'happy') }) }) } }, close(me, { does: 'wave' })];
    },
  },
  leaves: {
    name: 'Says goodbye and goes', says: ({ N }) => `${N} waves goodbye and walks away. Then ${N} stops and turns around once more.`,
    shows: ({ N, M }) => [`${N} stands in front of you and waves goodbye.`, `${N} walks away, stops, and turns around to you once more.`],
    fits: /\bgood-?bye\b|\bbye\b|\bfarewell\b|\bleav(es|ing)\b|\b(walk|go|run)(s|es|ing)? (away|off)\b/i,
    words: [['Do you really have to go?', 'Don\'t turn around. Please don\'t.'], ['Already? It is not even dark.', 'Same time tomorrow?'], ['So this is goodbye?', 'You forgot something. Me.']],
    can: (s) => !!s.walk && !!s.wave,
    shots(me) {
      const { skills: s, side } = me;
      const from = round(near(me) + 0.5);
      return [{ ...close(me, { does: 'wave', feels: 'sad' }), seconds: 3 }, { seconds: 5, camera: breath, star: { keys: [{ t: 0.1, side: 0, far: from }, { t: 3.5, side: round(side * 0.35), far: round(from + 3.4 * calmly(me)) }], ...acts(s, { walk: s.walk, turns: true, ...feeling(s, 'sad'), ...then({ t: 3.7, ...seesMe(s), ...feeling(s, 'happy') }) }) } }];
    },
  },
  waits: {
    name: 'Waits while you walk up', says: ({ N, looks = true }) => (looks ? `${N} stands there and waits. When I come closer, ${N} notices me.` : `${N} stands there all alone and waits, until I stand right in front of ${N}.`),
    shows: ({ N, M }) => [`You walk up to ${N}, who stands there and waits.`, `${N} looks at you from close by.`],
    fits: /\bwait(s|ing)?\b|\bstand(s|ing) (there|alone|still)\b|\blonely\b/i,
    words: [['Is somebody waiting for me?', 'You waited all night for me?'], ['Is this the right place?', 'Sorry I\'m late. Twenty years, right?'], ['Hello? Is anybody here?', 'There you are. Let\'s go home.']],
    can: () => true,
    shots(me) {
      const { skills: s, side, tall } = me;
      const go = round(Math.min(2.6, 1.5 * tall));
      return [{ seconds: 5, camera: { kind: 'walk', much: 1, go, from: 0.5, to: 4.3 }, star: { keys: [{ t: 0, side: round(side * 0.12), far: round(near(me) + 0.8 + go) }], ...alive(s), ...(s.flat ? {} : { look: { facing: side * 60 } }), ...acts(s, then({ t: 3.4, ...seesMe(s), ...feeling(s, 'surprised', 0.7) }), side) } }, close(me, { does: 'reach', facing: s.flat ? 0 : side * 20 })];
    },
  },
  passes: {
    name: 'Walks past and stops', says: ({ N }) => `${N} walks past, stops, and looks at me as if we knew each other.`,
    shows: ({ N, M }) => [`${N} walks past, stops, and turns to you.`, `${N} looks at you from close by.`],
    fits: /\b(walk|go|run|pass)(s|es|ing)? (past|by|me)\b/i,
    words: [['Excuse me. Do I know you?', 'I knew it. It is you.'], ['Hey... Wait a second.', 'You don\'t remember me, do you?']],
    can: (s) => !!s.walk,
    shots(me) {
      const { skills: s, side } = me;
      const far = round(near(me) + 1.8);
      const from = outside(far, me);
      const takes = Math.min(3, from / calmly(me));
      return [{ seconds: 5, camera: breath, star: { keys: [{ t: 0.3, side: round(-side * from), far }, { t: round(0.3 + takes), side: 0, far }], ...acts(s, { walk: s.walk, turns: true, ...then({ t: round(0.3 + takes), ...seesMe(s), ...feeling(s, 'surprised', 0.7) }) }) } }, close(me, { does: 'wave' })];
    },
  },
  finds: {
    name: 'Has been there all the time', says: ({ N }) => `I look over, and there is ${N}, who has been watching me the whole time.`,
    shows: ({ N, M }) => [`You look over, and there is ${N}, who watches you.`, `${N} looks at you from close by.`],
    fits: /\bwatch(es|ing)\b|\bstar(es|ing)\b|\bhid(es|ing)\b|\bsecretly\b|\bbehind me\b|\blooks? over\b|\bnotic/i,
    words: [['Why is it so quiet here?', 'How long have you been standing there?'], ['Is somebody watching me?', 'Oh. It is only you.']],
    can: () => true,
    shots(me) {
      const { skills: s, side, view, turns } = me;
      const far = round(near(me) + 2.6);
      // At first nobody is there, and at the end somebody stands in the picture. How far the viewer can look over depends on how wide the place is.
      const body = Math.atan(me.wide / 2 / far) / RAD;
      const at = Math.max(turns + 1.5, half(view) + body + 0.5 - turns);
      return [{ seconds: 4, camera: { kind: 'turn', much: 1, a: -side * turns, b: side * turns }, star: { keys: [{ t: 0, side: round(side * Math.tan(at * RAD) * far), far }], ...alive(s), ...acts(s, seesMe(s)) } }, close(me, { does: 'wave', seconds: 4 })];
    },
  },
  kneels: {
    name: 'Kneels beside something of yours', says: ({ N, M }) => `${N} kneels beside my ${M}. When I come closer, ${N} looks up at me.`,
    shows: ({ N, M }) => [`You walk up to ${N}, who kneels beside your ${M}.`, `${N} looks up at you.`],
    fits: /\bkneel|\bcrouch|\bpick(s|ing)? up\b|\brepair|\bfix(es|ing)?\b|\bfinds?\b|\bfound\b/i,
    words: [['Is that my {M}?', 'You kept it all these years?'], ['What did you find there?', 'You fixed it for me?']],
    with: 'prop', can: (s) => !!s.kneel && s.looks,
    shots(me, other) {
      const { skills: s, side, tall } = me;
      const go = round(Math.min(2.4, 1.4 * tall));
      // The viewer stops where the ground below the two is still in the picture, or what stands beside them would be gone.
      const view = { ...me.view, ...lower(me, 1.3).view };
      const far = round(Math.max(near(me) + 0.9, (focal(view) * view.eye) / Math.max(0.2, 0.95 - view.horizon)) + go);
      const apart = me.wide / 2 + other.wide / 2 + 0.1 + 0.2 * tall; // the knee in front needs room as well
      return [{ seconds: 5, camera: { kind: 'walk', much: 1, go, from: 0.5, to: 4.3 }, star: { keys: [{ t: 0, side: round((-side * apart) / 2), far }], look: { facing: side * 60 }, ...acts(s, { clip: s.kneel, ...then({ t: 3.4, ...seesMe(s), ...feeling(s, 'surprised', 0.6) }) }) }, other: beside(other, { side: (side * apart) / 2, far: far - 0.1 }, go) }, down(me, other)];
    },
  },
  both: {
    name: 'Stops talking when you come', says: ({ N, M }) => `${N} and ${M} whisper with each other. When I come closer, both stop and look at me.`,
    shows: ({ N, M }) => [`You walk up to ${N} and ${M}, who whisper with each other.`, `Both have stopped and look at you.`],
    fits: /\bwhisper|\btalk(s|ing)?\b|\bboth\b|\btogether\b|\bgossip/i,
    words: [['What are you two whispering about?', 'It\'s about me, isn\'t it?'], ['Why did you stop talking?', 'Okay. Which one of you broke it?']],
    with: 'character', can: (s, other) => s.looks && other.looks,
    shots(me, other) {
      const go = round(Math.min(2.2, 1.3 * me.tall));
      const apart = (me.wide + other.wide) / 2 + 0.35;
      const far = round(Math.max(near(me), near(other), (focal(me.view) * (apart + me.wide)) / ASPECT / 0.8) + 0.4);
      const one = (x, at, away, shot) => ({
        keys: [{ t: 0, side: round((at * apart) / 2), far: away }], ...(x.skills.flat ? alive(x.skills) : { look: { facing: -at * (shot ? 20 : 55) } }),
        ...acts(x.skills, shot ? { ...seesMe(x.skills), ...feeling(x.skills, 'surprised', 0.5) } : then({ t: 3.4, ...seesMe(x.skills), ...feeling(x.skills, 'surprised', 0.7) }), -at),
      });
      return [{ seconds: 5, camera: { kind: 'walk', much: 1, go, from: 0.4, to: 3.2 }, star: one(me, -me.side, round(far + go), 0), other: one(other, me.side, round(far + go), 0) }, { seconds: 3, camera: breath, star: one(me, -me.side, far, 1), other: one(other, me.side, far, 1) }];
    },
  },
  busy: {
    name: 'Is busy with something', says: ({ N }) => `${N} is busy with something. I come closer to see what it is.`,
    shows: ({ N, M }) => [`You walk up to ${N}, who is busy with something.`, `${N} goes on right in front of you.`],
    fits: /\bbusy\b|\bplay(s|ing)\b|\bwork(s|ing)\b|\bdanc|\bjuggl/i,
    words: [['What are you doing there?', 'Can I try it too?'], ['Is that a game?', 'Okay. Teach me.']],
    can: (s) => s.busy,
    shots(me) {
      const go = round(Math.min(2.4, 1.4 * me.tall));
      return [{ seconds: 5, camera: { kind: 'walk', much: 1, go, from: 0.5, to: 4.3 }, star: { keys: [{ t: 0, side: 0, far: round(near(me) + 0.8 + go) }] } }, close(me)];
    },
  },
  rolls: {
    name: 'Comes round the corner and stops', says: ({ N }) => `${N} comes round the corner, stops right in front of me and honks.`,
    shows: ({ N, M }) => [`${N} comes round the corner and stops in front of you.`, `${N} stands there with the engine running.`],
    fits: /\bdriv|\bhonk|\broll(s|ing)?\b|\bcorner\b|\bengine\b|\bpark/i,
    words: [['Wait... I know that sound.', 'You still run? After all these years?'], ['Is that who I think?', 'Fine. One more ride.']],
    drives: true, can: (s) => s.rolls,
    shots(me) {
      const { side } = me;
      const { flat } = me.skills;
      // It is seen from the side while it comes, and a 3D one from the front afterwards.
      const long = { ...me, wide: me.long };
      const far = round(near(long) + 1);
      const from = outside(far, long);
      const front = { ...me, wide: flat ? me.wide : 0.8 * me.wide + 0.6 * me.long };
      return [{ seconds: 5, camera: breath, hits: [{ t: 4, name: 'car-horn' }], star: { keys: [{ t: 0.4, side: round(-side * from), far }, { t: 3.4, side: 0, far }], ...(flat ? {} : { acts: { turns: true } }), rolls: 1 } }, { seconds: 3, camera: { kind: 'push', much: 1, go: 0.5 }, star: { keys: [{ t: 0, side: 0, far: round(near(front) + 0.7) }], ...(flat ? {} : { look: { facing: side * 35 } }), rolls: 1, sound: true } }];
    },
  },
};

// Why these files can't do it, in one sentence, or null. star and other: assets of the kit. type: what the star is in the library.
export function whyNotMeet(id, { star, other = null, type = 'character' }) {
  const m = Object.hasOwn(MEETINGS, id) ? MEETINGS[id] : null;
  if (!m) return 'There is no such meeting.';
  if (!!m.drives !== (type === 'vehicle')) return m.drives ? 'This is for something that drives.' : 'This is for a character.';
  if (m.with && !other) return m.with === 'prop' ? 'This needs one of your things as well.' : 'This needs a second character.';
  return m.can(skillsOf(star), other && skillsOf(other)) ? null : 'The file can\'t do that. A 3D file with a skeleton can.';
}

// Puts one together: a list of shots, each { seconds, camera, view, hits, star, other }. star and other hold what changes in a thing of a scene: keys, acts, look,
// sway, rolls, sound. tall, wide: how large they are in metres, wide is worked out from the file when it is not given. turns: how many degrees the viewer
// can look to each side before the picture of the place ends, see roomToTurn.
export function meet(id, { star, other = null, side = 1, view = VIEW, turns = 5.5 }) {
  const about = ({ asset, tall = asset.tall ?? 1.7, wide = widthOf(asset, tall) }) => ({ skills: skillsOf(asset), tall, wide, long: asset.figure ? widthOf(asset, tall, 90) : wide, points: asset.figure ? 0 : (asset.box?.[3] ?? 1) * (asset.height ?? 0), view, side, turns: Math.min(10, turns) });
  const me = about(star);
  return MEETINGS[id].shots(me, other && about(other)).map((shot) => ({ ...lower(me, 1.3), ...shot }));
}
// A place that is only as wide as the video is shown a little larger while somebody looks around, or its edge would come into the picture. Gives the
// background for that shot, with the horizon where it was, and how far the viewer can turn. size: [width, height] of the picture of the place.
const MARGIN = 5.5; // degrees
export function roomToTurn(background, size, view = VIEW) {
  const wide = 2 * half(view);
  const room = (b) => { const [x, , w] = cropOf(b, size, ASPECT); return (Math.min(x, 1 - x - w) / w) * wide; };
  if (!size?.[0] || room(background) >= MARGIN) return { background, turns: size?.[0] ? round(room(background)) : 10 };
  const zoom = round((background.zoom ?? 1) * (1 + (2 * MARGIN) / wide));
  const [, y, , h] = cropOf(background, size, ASPECT);
  const [, , , now] = cropOf({ ...background, zoom }, size, ASPECT);
  const larger = { ...background, zoom, y: round(y + view.horizon * (h - now) + now / 2) };
  return { background: larger, turns: round(Math.max(3, room(larger))) };
}
