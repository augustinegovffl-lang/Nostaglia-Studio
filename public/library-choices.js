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
// The one to begin with: from whoever was in a video the last time, and otherwise the first there is. Two that were put together already come last, because
// somebody who opens this window wants to choose.
export function firstOf(choices, profile) {
  const single = choices.filter((c) => !c.joined);
  return single.find((c) => c.profile.id === profile) ?? single[0] ?? choices[0] ?? null;
}
