// What a page shows about a film is put together out of many parts. When one of them breaks, all the others are shown all the same, and the way into the film stays there:
// whoever finds an empty page thinks that everything is lost.
const told = new Map(); // an open page asks again every two seconds, and one mistake belongs into the log once
// work(): gives what is shown. what: what that is, for the log. instead: shown when it breaks, or a function that gives it.
export function anyway(what, work, instead = null) {
  try { return work(); } catch (err) {
    if (told.get(what) !== err.message) { told.set(what, err.message); console.error(`${what}:`, err); }
    return typeof instead === 'function' ? instead() : instead;
  }
}
