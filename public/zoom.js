// An upright picture stays small, even in a large window. One click shows the spot that was clicked as large as it really is, moving the mouse looks around in
// it, and one more click brings the whole picture back. Its frame stays where it is, so nothing around it moves.
const [LEAST, MOST] = [2, 4];
const within = (v) => Math.min(1, Math.max(0, v));

export function zoomable(img) {
  let large = 1; // how many times
  const at = { x: 0.5, y: 0.5 }; // where somebody looks, as a part of the picture
  const show = () => {
    const cut = (v) => `${(v * (1 - 1 / large) * 100).toFixed(2)}%`;
    Object.assign(img.style, large === 1 ? { transform: '', transformOrigin: '', clipPath: '', cursor: 'zoom-in' } : {
      transform: `scale(${large})`, transformOrigin: `${at.x * 100}% ${at.y * 100}%`, clipPath: `inset(${cut(at.y)} ${cut(1 - at.x)} ${cut(1 - at.y)} ${cut(at.x)})`, cursor: 'zoom-out',
    });
    img.title = large === 1 ? 'Click to look closer' : 'Click to see all of it';
    if (img.parentElement) img.parentElement.style.overflow = large === 1 ? '' : 'clip'; // what is outside of the frame is no reason for scroll bars
  };
  // Where the mouse is in its frame. What the browser measures is the enlarged picture.
  const look = (e) => {
    const now = img.getBoundingClientRect();
    const [width, height] = [now.width / large, now.height / large];
    const [left, top] = [now.left - at.x * width * (1 - large), now.top - at.y * height * (1 - large)];
    Object.assign(at, { x: within((e.clientX - left) / width), y: within((e.clientY - top) / height) });
  };
  const turn = () => { large = large === 1 ? Math.min(MOST, Math.max(LEAST, img.naturalWidth / img.offsetWidth)) : 1; show(); };
  img.addEventListener('click', (e) => { look(e); turn(); });
  img.addEventListener('pointermove', (e) => { if (large > 1) { look(e); show(); } });
  img.addEventListener('pointerleave', () => { if (large > 1) turn(); });
  img.addEventListener('keydown', (e) => { if (e.key === 'Enter') { Object.assign(at, { x: 0.5, y: 0.5 }); turn(); } });
  img.tabIndex = 0;
  show();
  return img;
}
