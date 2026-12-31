// The scenes of a video one after the other, with everything that was measured in each of them, for its report: right after it was made (scene.js), in a clip of
// the video AI (src/sight), when something was made out of somebody's own picture (src/approval/measured.js), and in the finished film. Where every part of a
// scene comes from, and what went to an AI for it, is told by src/approval/gets.js.
import { measuredOf } from '../approval/measured.js';
import { currentClip, currentPicture } from '../media.js';
import { readNumbers } from '../sight/index.js';

const STATE = { same: 'fine', changed: 'found', unsure: 'open', ok: 'fine', found: 'found' };

// report: { findings } of the newest report of its film, or null. Gives [{ id, n, name, url, moves, rows: [{ state: 'found' | 'open' | 'fine', text, at }] }]. url: its
// clip, or its picture when nothing moves in it. at: seconds of the scene, or null where the text says it itself.
export function measuredByScene(project, report = null) {
  const found = Object.values(report?.findings ?? {}).filter((f) => f.state === 'found');
  return project.scenes.map((scene, i) => {
    const [picture, clip] = [currentPicture(project, scene), currentClip(project, scene)];
    const was = project.media?.[scene.id];
    const rows = !picture && !clip && (was?.pictures?.length || was?.clips?.length) ? [{ state: 'open', text: 'It was changed since it was made, so what was measured before doesn\'t count any more.', at: null }] : [
      ...(clip?.beside?.rows ?? []).map(({ state, text, at = null }) => ({ state, text, at })),
      ...(clip?.sight ? readNumbers(clip.sight).map(({ state, text }) => ({ state: STATE[state] ?? 'open', text, at: null })) : []),
      ...[picture, clip].flatMap((v) => (v ? measuredOf(project, v.file) : [])).map(({ state, text }) => ({ state: STATE[state] ?? 'open', text, at: null })),
      ...found.flatMap((f) => f.items.filter((x) => x.n === i + 1).map((x) => ({ state: 'found', text: `In the finished film: ${x.text}`, at: null }))),
    ];
    const shown = clip ?? picture;
    return { id: scene.id, n: i + 1, name: scene.title || `Scene ${i + 1}`, url: shown ? `/files/${project.id}/media/${encodeURIComponent(shown.file)}` : null, moves: !!clip, rows: rows.filter((r, k) => rows.findIndex((x) => x.text === r.text) === k) };
  });
}
