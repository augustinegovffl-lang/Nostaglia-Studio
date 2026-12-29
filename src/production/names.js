// Names for the people and animals of a story. A small model that has to think up a name nearly always says the same: in seven of thirteen
// cartoons that Gemma wrote, somebody was called Pip. It takes over what stands in its question, so four others stand there, for every idea
// other ones. None of them is a thing as well, or the picture AI would paint an olive for Olive.
const words = (text) => text.trim().split(/\s+/);
const FUNNY = {
  she: words(`Alma Berta Betty Cora Dagmar Della Dolores Doris Edna Etta Freda Gerda Gilda Gladys Greta Gwen Hattie Hilda Ines Ingrid Irma Juno Kiki Lorna Lotte Mabel
    Maude Mavis Mimi Nell Nina Olga Oona Petra Phyllis Rhonda Rita Selma Tess Thelma Tilda Trudy Uma Vera Wanda Wilma Yolanda Yvonne Zora`),
  he: words(`Albert Alfie Arlo Benny Boris Bruno Cecil Clyde Duncan Enzo Fritz Gordon Harold Horace Hugo Ivo Jerome Jojo Keith Kurt Lars Lenny Leopold Monty Morris Ned
    Nigel Omar Otis Pablo Quentin Rocco Rolf Rufus Sid Sven Tito Vince Vito Wally Wendell Yusuf Zack Zeno`),
};
const PLAIN = {
  she: words('Alice Anna Elise Ellen Esther Frances Hannah Helen Irene Judith Julia Laura Lena Louise Magda Marta Miriam Naomi Nora Rosa Ruth Sofia Teresa Vera'),
  he: words('Adrian Anton Daniel David Edgar George Henry Jacob Joseph Karl Leon Martin Nathan Oskar Paul Peter Philip Robert Samuel Simon Theo Victor Walter'),
};

// Always the same ones for the same idea, so that every draft of a story hears the same question. Women and men take turns.
export function namesFor(idea, { quiet = false } = {}) {
  let n = 7;
  for (const c of String(idea).toLowerCase()) n = (n * 31 + c.codePointAt(0)) % 1000003;
  const { she, he } = quiet ? PLAIN : FUNNY;
  const two = (list, k) => { const first = k % list.length; return [list[first], list[(first + 1 + (k % (list.length - 1))) % list.length]]; };
  const [a, b] = [two(she, n), two(he, Math.floor(n / 7))];
  return n % 2 ? [a[0], b[0], a[1], b[1]] : [b[0], a[0], b[1], a[1]];
}
