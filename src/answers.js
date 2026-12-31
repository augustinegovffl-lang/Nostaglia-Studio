// Reads JSON out of the answer of a language model. A small model writes text around it, forgets a comma, or closes a bracket too
// many or too few, and one slip must not cost a whole story.
export const readJson = (text) => {
  try {
    return JSON.parse(text.replace(/,(\s*[\]}])/g, '$1'));
  } catch {
    return null;
  }
};

// The end of the { } block that starts at a place in the text, or -1 when it is never closed.
export function blockEnd(text, from) {
  let depth = 0;
  let quoted = false;
  for (let i = from; i < text.length; i += 1) {
    if (quoted && text[i] === '\\') i += 1;
    else if (text[i] === '"') quoted = !quoted;
    else if (!quoted && text[i] === '{') depth += 1;
    else if (!quoted && text[i] === '}' && (depth -= 1) === 0) return i + 1;
  }
  return -1;
}

// The one object in an answer, or null when it can't be read as a whole.
export const jsonIn = (answer) => (answer.includes('{') ? readJson(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1)) : null);

// The objects of a list in a broken answer, each read on its own. until: the key after the list.
export function objectsOf(answer, key, until) {
  const from = answer.search(new RegExp(`"${key}"\\s*:\\s*\\[`));
  if (from < 0) return [];
  const end = until ? answer.slice(from).search(new RegExp(`"${until}"\\s*:`)) : -1;
  const part = answer.slice(from, end < 0 ? undefined : from + end);
  const found = [];
  for (let at = part.indexOf('{'); at >= 0;) {
    const stop = blockEnd(part, at);
    const object = stop < 0 ? null : readJson(part.slice(at, stop));
    if (object) found.push(object);
    at = part.indexOf('{', object ? stop : at + 1);
  }
  return found;
}
