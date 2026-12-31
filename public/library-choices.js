// What of the own library can stand in a scene, for a window in which somebody only has to choose. Without a page, so tests can look at it.
// library: as from GET /api/library.
export const usable = (p) => (p.assets ?? []).filter((a) => !a.away && a.kind === 'picture');
// Everything in the library that can stand there: files for scenes first, and the pictures that the AI copies from, which work just as well. One that has
// become a file already is only shown once.
export function choicesOf(library, type) {
  return library.filter((p) => p.type === type).flatMap((p) => {
    const files = usable(p);
    return [
      ...files.map((a) => ({ key: `${p.id} ${a.id}`, profile: p, asset: a, url: a.urls.shown ?? a.urls.original, name: a.joined ? a.name : p.name, joined: !!a.joined })),
      ...p.pictures.filter((x) => !files.some((a) => a.reference === x.file)).map((x) => ({ key: `${p.id} ${x.file}`, profile: p, picture: x.file, url: x.url, name: p.name })),
    ];
  });
}
// Whether both are the very same file, because one picture shows somebody together with their vehicle and was added for both. a, b: files from the library. A picture
// that the AI copies from only is one when it has become a file for scenes, see fromReference in src/shelf.js.
export const sameFile = (a, b) => !!a?.original && a.original[0].sha256 === b?.original?.[0].sha256;
// Whether somebody's own picture shows a vehicle as well. wheels: what was found in it, see find-wheels.js. Two of them are as high as a wheel of a small car beside
// somebody who sits in it. What looks like a wheel at a shoe or a button is far smaller.
export const showsVehicle = (asset, wheels) => wheels.length > 1 && wheels.every((w) => w.r >= 0.08 * (asset.box?.[3] ?? 1));
// A name that the app has given, because the name of the file said nothing, see saysNothing in src/imports.js.
export const isNamed = (name) => !/^My (character|vehicle|object|place)( \d+)?$/.test(name);
// The one to begin with: from whoever was in a video the last time, and otherwise the first there is. Two that were put together already come last, because
// somebody who opens this window wants to choose. shapes: how much higher than wide the pictures are, by the key of their choice. Those that the AI copies from often
// show the same one from several sides, and a face alone can't sit in a vehicle. So the first one that shows somebody whole, or a vehicle from the side, comes before
// the others. A file that was made for scenes is what somebody has chosen already.
const FITS = { character: (shape) => shape >= 1.4, vehicle: (shape) => shape <= 0.85 };
export function firstOf(choices, profile, shapes = new Map()) {
  const single = choices.filter((c) => !c.joined);
  const first = single.find((c) => c.profile.id === profile) ?? single[0] ?? choices[0] ?? null;
  return (first?.picture && single.find((c) => c.profile.id === first.profile.id && FITS[c.profile.type]?.(shapes.get(c.key)))) || first;
}
