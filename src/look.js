// Finds out whether a picture shows a person, with a small face finder that runs on this computer.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { output } from './film.js';
import { narratorPython } from './local.js';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODEL = path.join(here, 'models', 'face_detection_yunet_2023mar.onnx');

// Returns { face, skin, hairColour, topColour }, or null when the picture could not be checked.
export async function lookAtPicture(picture) {
  if (!fs.existsSync(narratorPython())) return null;
  try {
    return JSON.parse((await output(narratorPython(), [path.join(here, 'scripts', 'look_at_picture.py')], JSON.stringify({ picture, model: MODEL }))).trim().split('\n').pop());
  } catch (err) {
    console.error(err);
    return null;
  }
}
