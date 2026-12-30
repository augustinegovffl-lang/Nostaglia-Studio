// A small copy of a picture, for everything that is measured in it: how bright a place is, where grass grows, what somebody has clicked on.
//
// Every browser draws a picture much smaller in its own way. Safari's engine takes only a few points of it at once then, so a meadow keeps all its bright blades
// and dark gaps, seems a third brighter, and whoever stands in it gets too much light. So it gets smaller by half at a time, each new point the middle of four.
// That is the same in every browser.

// The sizes on the way from one size to another, the last one included: never less than half of the one before.
export function halvings([width, height], [w, h]) {
  const list = [];
  for (let now = [width, height]; ;) {
    now = [[now[0], w], [now[1], h]].map(([a, b]) => Math.max(1, Math.round(Math.max(b, a / 2))));
    list.push(now);
    if (now[0] <= Math.max(1, Math.round(w)) && now[1] <= Math.max(1, Math.round(h))) return list;
  }
}

// image: whatever a canvas can draw. part: [x, y, width, height] of it in points, all of it when that is left out. Gives a canvas that can be read.
export function shrunk(image, width, height, part = [0, 0, image.naturalWidth ?? image.width, image.naturalHeight ?? image.height]) {
  let [now, [x, y, w, h]] = [image, part];
  for (const [nw, nh] of halvings([w, h], [width, height])) {
    const next = Object.assign(document.createElement('canvas'), { width: nw, height: nh });
    const pen = next.getContext('2d', { willReadFrequently: true });
    pen.imageSmoothingQuality = 'low'; // exactly the four points around it. The better ones are not the same everywhere
    pen.drawImage(now, x, y, w, h, 0, 0, nw, nh);
    [now, x, y, w, h] = [next, 0, 0, nw, nh];
  }
  return now;
}
// And its points at once.
export const pointsIn = (image, width, height, part) => { const canvas = shrunk(image, width, height, part); return canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height); };
