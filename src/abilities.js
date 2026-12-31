// What each model on this Mac can really do, in plain words. yes: the model is built for it and the app uses it. partly: it works sometimes,
// or only for a part of it. no: it can't, whatever somebody writes into the box. Nothing here is a promise about how good it looks: only
// "tested" says what was seen, and what was never seen on this Mac says so.
import { canRead } from './motions.js';
import { allWorked } from './motions-worked.js';
import { hasAddon, megabytes } from './encounter/addons.js';
import { engineStatus } from './local.js';

export const ASKED = [
  ['reference', 'Animate from your reference pictures'], ['identity', 'Keep the character the same'], ['face', 'Change the expression'], ['eyes', 'Move head and eyes'], ['body', 'Natural body movement'],
  ['guidance', 'Follow a movement that it is shown'], ['camera', 'Control the camera'], ['place', 'Keep the background the same'], ['ends', 'Begin and end on your pictures'], ['steady', 'Stay calm from picture to picture'], ['check', 'Notice its own mistakes'],
];
const can = (state, says) => ({ state, says });
const LTX = 'LTX-2.3';
export async function abilities() {
  const engine = await engineStatus();
  const missing = new Set(engine.missing ?? []);
  const has = (word) => ![...missing].some((m) => m.toLowerCase().includes(word));
  const need = (id) => (hasAddon(id) ? '' : ` It needs one free file of ${megabytes(id)} MB first.`);
  const guided = allWorked().filter((x) => ['depth', 'real'].includes(x.way) && Number.isFinite(x.score));
  return {
    asked: ASKED.map(([id, name]) => ({ id, name })),
    models: [
      {
        id: 'flux', name: 'FLUX.2 klein', role: 'Paints the first picture', installed: has('flux') && has('picture'), can: {
          reference: can('yes', 'Copies from up to four of your pictures at once.'), identity: can('partly', 'Usually close. Small things such as markings can change, so look at every picture.'), face: can('yes', 'Paints another expression into a picture.'),
          eyes: can('partly', 'Only in a still picture.'), body: can('partly', 'Only a pose in a still picture.'), guidance: can('no', 'It makes no movement.'), camera: can('partly', 'Keeps the view of a rough picture that it is shown.'),
          place: can('partly', 'Copies the place from an earlier picture.'), ends: can('yes', 'Can paint the picture that a clip ends on.'), steady: can('no', 'It makes single pictures.'), check: can('no', 'The app looks at the pictures instead.'),
        },
      },
      {
        id: 'ltx', name: LTX, role: 'Turns the first picture into a clip', installed: has('ltx') && has('video'), can: {
          reference: can('partly', 'It starts from one picture. It never sees your other reference pictures.'), identity: can('partly', 'It drifts away from a good first picture, most of all when somebody turns or leaves the view. Not solved.'), face: can('partly', 'Words suggest it. Small changes work better than big ones.'),
          eyes: can('partly', 'Words suggest it. When exactly it happens is up to the model.'), body: can('partly', 'Slow, simple movements. Hands and walking legs often go wrong.'), guidance: can('no', 'Not by itself. See the two add-ons beside it.'), camera: can('partly', 'Words suggest it. It is not held to them.'),
          place: can('partly', 'Holds while the camera is calm. What was out of view is made up again.'), ends: can('yes', 'Begins on a picture, and can end on a second one.'), steady: can('partly', 'Calm within one clip of about five seconds, less so from clip to clip.'), check: can('no', 'The app looks at the clips instead.'),
        },
      },
      {
        id: 'depth', name: `${LTX} with the distance add-on`, role: 'Follows how far away everything is', installed: hasAddon('depth'), size: megabytes('depth'), can: {
          reference: can('partly', 'As without it.'), identity: can('partly', 'It holds the outline, not the face.'), face: can('no', 'A face is too flat for it. Words only.'), eyes: can('partly', 'Turns of the head, not the eyes.'), body: can('partly', 'Only movements that are in the film it is shown.'),
          guidance: can('yes', `It is made for this.${need('depth')}`), camera: can('yes', 'The camera path is in every picture that it follows.'), place: can('partly', 'Shapes stay in place. Colours and small things may change.'), ends: can('yes', 'As without it.'), steady: can('partly', 'Not measured here yet.'), check: can('no', 'The app looks at the clips instead.'),
        },
      },
      {
        id: 'real', name: `${LTX} with the 3D add-on`, role: 'Turns a rough 3D film into a real-looking one', installed: hasAddon('real'), size: megabytes('real'), can: {
          reference: can('partly', 'As without it.'), identity: can('partly', 'It makes the figure anew out of a rough one. In the gaming film it came out like plastic. So in version C of the test, and in the scenes of a film, your own files are laid over what it makes.'), face: can('partly', 'Only what is in the rough film.'), eyes: can('partly', 'Only what is in the rough film.'), body: can('yes', 'Follows legs and hands of the rough film.'),
          guidance: can('yes', `It is made for this.${need('real')}`), camera: can('yes', 'The camera path is in every picture that it follows.'), place: can('partly', 'Shapes stay in place. Fast looks to the ground became mush in the gaming film.'), ends: can('yes', 'As without it.'), steady: can('partly', 'Good when the movement is slow.'), check: can('no', 'The app looks at the clips instead.'),
        },
      },
      {
        id: 'app', name: 'The app itself', role: 'Moves your own files, measures, checks and joins', installed: canRead(), can: {
          reference: can('partly', 'Moves your own files in its scenes, without any AI. It paints nothing new.'), identity: can('partly', 'Your own files stay exactly as they are when it moves them, or lays them over a film. In what a model has painted it finds faces that change a lot. Small drifts need your eyes.'), face: can('partly', 'Only of a 3D file that brings feelings along. A flat picture keeps its face.'), eyes: can('partly', 'The eyes and lids of flat pictures, such as one glance to the side. The head only of 3D files.'), body: can('partly', '3D files with a skeleton, and your own hands and legs when you walk through a scene. Flat pictures keep their pose.'),
          guidance: can('yes', 'Reads the camera path, the pace, the pauses and the cuts out of a video. Not hands, bodies or faces.'), camera: can('yes', 'Adds a light sway afterwards, and draws the film that the add-ons follow.'), place: can('partly', 'Evens out the colours between scenes.'), ends: can('yes', 'Carries on from the last picture of the clip before.'),
          steady: can('yes', 'Draws the pictures in between, so slow movement does not jerk.'), check: can('partly', 'Notices jumps, flashes and clips that stand still, films them again, at most three times, and measures how well a movement was followed. Fingers and feelings need your eyes.'),
        },
      },
    ],
    tested: guided.length ? `Following a movement was measured on this Mac ${guided.length === 1 ? 'once' : `${guided.length} times`}: ${Math.round((guided.reduce((n, x) => n + x.score, 0) / guided.length) * 100)} of 100 on average.` : 'Following a movement was not tried on this Mac yet. The movement test on this page shows it.',
  };
}
