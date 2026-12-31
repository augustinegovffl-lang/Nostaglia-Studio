// What can be heard. A film whose window is closed would go on sounding with nothing left on the page that stops it, also when it was still being opened (which takes Safari some seconds). So a window
// that is closed falls silent, whatever plays under a window that opens stops, and when something begins to sound, what sounded before stops. Films without their sound may run beside each other.
const within = (box) => [...(box.querySelectorAll?.('video, audio') ?? [])];
const sounds = (film) => !film.muted && film.volume > 0;
const others = []; // ways to stop what sounds without being a film, see alsoSounds
const stop = (films) => { for (const film of films) if (!film.paused) film.pause(); };
const stopAllBut = (its) => { stop(within(document).filter((film) => sounds(film) && !its(film))); };

export function oneIsHeard() {
  document.addEventListener('close', ({ target }) => stop(within(target)), true);
  document.addEventListener('play', ({ target }) => { if (sounds(target)) { stopAllBut((film) => film === target); for (const hush of others) hush(); } }, true);
  // Nothing says that a window opens, so its mark is watched.
  new MutationObserver((changes) => {
    for (const { target } of changes) if (target.matches('dialog[open]')) { stopAllBut((film) => target.contains(film)); for (const hush of others) hush(); }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
}

// The preview of a scene has a sound too, and is no film. hush: stops it. Gives what has to be called when it begins.
export function alsoSounds(hush) { others.push(hush); return () => stopAllBut(() => false); }
