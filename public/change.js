// "Make the can bigger", typed right at a finished picture, clip or video. Works out whether that is about the picture or the movement.
const MOVES = /\b(mov(e|es|ing|ement)|motion|walk\w*|runs?|running|turn(s|ing)?|wav(e|es|ing)|nod\w*|jump\w*|hugs?|hugging|driv(e|es|ing)|slow(er|ly)?|fast(er)?|quick(er|ly)?|speed|camera|shak(e|es|ing|y)|still|stops?|starts?|sounds?|noise|wind|blink\w*|reach\w*|sits?|kneel\w*|lifts?|gives?|takes?|cr(y|ies|ying)|laugh\w*|smil(es|ing))\b/i;
const LOOKS = /\b(bigger|larger|smaller|big|small|size|colou?rs?|red|blue|green|yellow|orange|black|white|purple|brighter|darker|remove|add|replace|instead of|background|sky|sunset|looks? like|wears?|wearing|clothes|shirt|hat|hair|face)\b/i;
export const isAboutMovement = (text) => MOVES.test(text) && !LOOKS.test(text);

// The scene that is on screen at a moment of the finished video. starts: the second at which each scene begins.
export const sceneAt = (starts, seconds) => Math.max(0, (starts || []).findLastIndex((s) => s <= seconds + 0.02));
