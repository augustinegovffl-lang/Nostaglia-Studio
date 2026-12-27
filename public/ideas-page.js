// The start page: moving examples of what can be made. Pressing one puts its idea in the box, where it can still be changed.
import { el } from './dom.js';

export const HUSS = 'In this town, every time somebody goes "huss, huss, huss," a kid falls out of the sky';

// file: public/ideas/<file>.mp4 and .jpg, our own work. mode: what understand.js makes of the idea.
export const IDEAS = [
  { file: 'goose', name: 'The goose chase', mode: 'town', idea: 'In this town, a goose steals my cabbage, and I chase it through the gym, through a wedding and through a wall' },
  { file: 'van', name: 'Breakdown at sunset', mode: 'gaming', idea: 'A cartoon hero from my childhood game has broken down on a hill at sunset, and I bring the toolbox' },
  { file: 'cat', name: 'Clay cat on the job', mode: 'cartoon', idea: 'A claymation short about a nervous cat on his first day as a delivery driver' },
  { file: 'secrets', name: 'Paying with secrets', mode: 'town', idea: 'In this town, you pay for everything with secrets' },
  { file: 'temple', name: 'The temple door', mode: 'gaming', idea: 'Through my own eyes: two little heroes from an old puzzle game, one of fire and one of water, wait at a forest temple door, and I bring the stone key' },
  { file: 'huss', name: 'Kids from the sky', mode: 'town', idea: HUSS },
  { file: 'stove', name: 'Stuck in the clock factory', mode: 'cartoon', idea: 'A funny 3D cartoon about a little stove and a glass teapot who are stuck in a clock factory' },
  { file: 'moon', name: 'Dave owns the moon', mode: 'town', idea: 'In this town, a homeless man secretly owns the school, the hospital and the moon' },
  { file: 'glass', name: 'Waiting for her', mode: 'cinematic', idea: 'A cinematic 3D film about two old toys in a cold greenhouse, who wait for the girl who once left them there' },
  { file: 'canoe', name: 'Dad and the canoe', mode: 'town', idea: 'In this town, Dad swaps everything the family owns for one used canoe' },
];

// modes(): the kinds of video, for their names. use(idea): somebody chose one.
export function ideaWall(box, { modes, use }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  // Only what is on the screen plays, so a long page costs nothing.
  const seen = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting && !still.matches) target.play().catch(() => {});
      else target.pause();
    }
  }, { threshold: 0.2 });
  return () => box.replaceChildren(...IDEAS.map(({ file, name, mode, idea }) => {
    const video = el('video', { src: `/ideas/${file}.mp4`, poster: `/ideas/${file}.jpg`, muted: true, loop: true, playsInline: true, preload: 'none', tabIndex: -1, 'aria-hidden': 'true' });
    seen.observe(video);
    return el('button', { type: 'button', class: 'idea', 'data-mode': mode, title: idea, onclick: () => use(idea) }, [
      video, el('strong', { textContent: name }), el('span', { textContent: modes().find((m) => m.id === mode)?.name || '' }),
    ]);
  }));
}
