// The start page: moving examples of what can be made. Pressing one puts its idea in the box, where it can still be changed.
import { el } from './dom.js';

export const HUSS = 'In this town, every time somebody goes "huss, huss, huss," a kid falls out of the sky';

// Four at most, so that all of them fit beside the box without scrolling.
// file: public/ideas/<file>.mp4 and .jpg, our own work. mode: what understand.js makes of the idea.
export const IDEAS = [
  { file: 'huss', name: 'Kids from the sky', mode: 'town', idea: HUSS },
  { file: 'van', name: 'Sunset rescue', mode: 'gaming', idea: 'A cartoon hero from my childhood game has broken down on a hill at sunset, and I bring the toolbox' },
  { file: 'glass', name: 'Waiting for her', mode: 'cinematic', idea: 'A cinematic 3D film about two old toys in a cold greenhouse, who wait for the girl who once left them there' },
  { file: 'cat', name: 'Cat\'s first day', mode: 'cartoon', idea: 'A claymation short about a nervous cat on his first day as a delivery driver' },
];

// What "Give me an idea" shows: ideas with a finished story, each of them once and in no order, and every time another kind of video.
// finished: [{ mode, idea }]. The function it gives takes the kind that somebody chose by hand, or nothing. It returns null when all were shown.
export function ideaTurns(finished, random = Math.random) {
  const mix = (list) => list.map((one) => [random(), one]).sort(([a], [b]) => a - b).map(([, one]) => one);
  const kinds = mix([...new Set(finished.map((f) => f.mode))]);
  const left = Object.fromEntries(kinds.map((kind) => [kind, mix(finished.filter((f) => f.mode === kind))]));
  return (wanted) => {
    const kind = wanted || kinds.find((k) => left[k].length);
    if (!left[kind]?.length) return null;
    kinds.push(...kinds.splice(kinds.indexOf(kind), 1)); // to the end of the line
    return left[kind].shift().idea;
  };
}

// modes(): the kinds of video, for their names. use(idea): somebody chose one.
export function ideaWall(box, { modes, use }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  // Only what is on the screen plays.
  const shown = new Set();
  const play = () => {
    for (const video of shown) if (video.paused && !still.matches) video.play().catch(() => {});
  };
  const seen = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) shown.add(target);
      else { shown.delete(target); target.pause(); }
    }
    play();
  }, { threshold: 0.2 });
  // While a MacBook saves power, Safari starts no video before a click.
  addEventListener('click', play, true);
  return () => box.replaceChildren(...IDEAS.map(({ file, name, mode, idea }) => {
    const video = el('video', { src: `/ideas/${file}.mp4`, poster: `/ideas/${file}.jpg`, muted: true, loop: true, playsInline: true, preload: 'none', tabIndex: -1, 'aria-hidden': 'true' });
    seen.observe(video);
    return el('button', { type: 'button', class: 'idea', 'data-mode': mode, title: idea, onclick: () => use(idea) }, [
      video, el('span', { class: 'about' }, [el('strong', { textContent: name }), el('small', { textContent: modes().find((m) => m.id === mode)?.name || '' })]),
    ]);
  }));
}
