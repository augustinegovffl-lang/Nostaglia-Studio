// Which movement a scene follows, how, and how strongly, as it is saved with the scene. See guide.js.
const WAYS = ['depth', 'real', 'words'];
export const cleanGuide = (g) => (g && typeof g === 'object' && /^[a-z0-9-]{2,64}$/.test(g.id ?? '') ? { id: g.id, way: WAYS.includes(g.way) ? g.way : 'words', much: Math.min(1.5, Math.max(0.3, Math.round((Number(g.much) || 1) * 10) / 10)) } : null);
