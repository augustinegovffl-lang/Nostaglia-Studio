// Cuts a picture with joints into its parts, beside the page, see cutUp in puppet.js.
import { cutParts } from './joints.js';

onmessage = ({ data: { id, picture, skin } }) => {
  try {
    const made = cutParts(picture, skin);
    postMessage({ id, made }, [...made.pages, ...made.layers.flatMap((l) => [l.fill, l.net.at, l.net.hangs, l.net.index])].map((x) => x.buffer));
  } catch (err) { postMessage({ id, error: err.message }); }
};
