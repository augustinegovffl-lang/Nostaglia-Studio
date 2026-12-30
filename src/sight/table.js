// What Augustin asked for on 29 December 2026: eight things about movement and people that the app should notice without relying on Gemma alone. For
// each of them: who looks at it when no tool was fetched, which tool adds something, how often that was right, and what still only a person can tell.
// The last one came with their own characters.
// The numbers were counted on finished clips before any tool was offered, see the README.
import { COUNTED as BY_GEMMA } from '../inspect/catalogue.js';
import { COUNTED, LIMITS } from './index.js';
import { bringing, describeTools } from './tools.js';

const rate = ({ found, bad, wrong, good }) => ({ found, bad, wrong, good });
export const ROWS = [
  { id: 'walking', name: 'Walking abnormalities', tool: 'body', without: 'Only you.', adds: 'Whether the legs take turns. That can be told when somebody walks past the camera, not when they come straight towards it.', counted: rate(COUNTED.walk), open: 'Counted on real walks whose legs were made to move as one. Other strange steps are for you to see.' },
  { id: 'feet', name: 'Foot sliding', tool: 'body', without: 'Only you.', adds: 'Whether a foot that stands on the ground slides over it. Strong slides are noticed nearly always (96 of 100), small ones hardly ever.', counted: rate(COUNTED.feet), open: null },
  { id: 'body', name: 'Body positioning', tool: null, without: 'Only you. In This Town, the app measures it in its own 3D scene.', adds: 'The tool for steps follows arms and legs, but no rule tells a strange pose from a normal one.', counted: null, open: 'Strange poses in every other kind of video.' },
  { id: 'hands', name: 'Hand positioning', tool: null, without: 'Only you.', adds: 'Two tools for hands were tried. They find a hand, but don\'t notice one finger too many.', counted: null, open: null },
  { id: 'things', name: 'Object interactions', tool: 'things', without: `Gemma. It noticed ${BY_GEMMA.gone.found} of ${BY_GEMMA.gone.bad} missing things.`, adds: 'Whether everything that the plan names is really there. It was right more often than Gemma.', counted: rate(COUNTED.thing), open: 'Whether a hand really holds a thing, only you can tell.' },
  { id: 'face', name: 'Facial consistency', tool: 'faces', without: 'Only you.', adds: 'Whether a face turns into another one while the clip runs.', counted: rate(COUNTED.changes), open: null },
  { id: 'person', name: 'Character identity changes', tool: 'faces', without: `Gemma. It noticed ${BY_GEMMA.face.found} of ${BY_GEMMA.face.bad} other faces.`, adds: 'Whether somebody is still the same person from one scene to the next.', counted: rate(COUNTED.less), open: 'A face that is only a little off, Gemma notices better. So both look.' },
  { id: 'clothes', name: 'Clothing changes', tool: null, always: true, without: 'The app measures the colours by itself.', adds: null, counted: rate(COUNTED.clothes), open: `A shirt that only loses its pattern is not noticed that way. Gemma noticed ${BY_GEMMA.clothes.found} of ${BY_GEMMA.clothes.bad} of those.` },
  { id: 'who', name: 'Your characters twice, or gone', tool: 'things', without: 'Gemma counts them. How often that is right, nobody has counted yet.', adds: 'It counts everybody in the picture that a clip began with, and then in the clip. Only for clips that the video AI makes out of your own pictures.', counted: rate(COUNTED.who), open: 'In 12 of 30 clips of finished videos it could not tell. Then Gemma\'s word counts.' },
];
export const describeSight = () => ({ tools: describeTools(), bringing: bringing(), rows: ROWS, limits: LIMITS });
