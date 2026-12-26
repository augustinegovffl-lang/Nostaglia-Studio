// The ways to make the picture of a scene, from today's to the largest. Each one changes one thing about the one before, so that
// making the same scene in all of them shows what helps. options.way says which one a video uses.
//   prepared  small pictures of the person's are enlarged, the face goes along from close by, and one picture decides about the clothes
//   whole     the model paints the place, the hero, the vehicle and the can together, and nothing is laid over it afterwards
//   size, steps   for the picture model; without them the usual ones
export const WAYS = {
  plain: { title: 'Today\'s settings', about: 'Your pictures as they are. The can is laid in afterwards.' },
  prepared: { title: 'Better prepared pictures', about: 'Small pictures are enlarged, and the face is sent from close by as well.', prepared: true },
  whole: { title: 'Whole picture in one go', about: 'Place, character, vehicle and can are painted together. Nothing is laid in afterwards.', prepared: true, whole: true },
  large: { title: 'Whole picture, larger', about: 'The same with more than twice as many pixels.', prepared: true, whole: true, size: { width: 1008, height: 1872 } },
  steps: { title: 'Whole picture, 8 steps', about: 'The usual size, with twice as many steps.', prepared: true, whole: true, steps: 8 },
};
export const wayOf = (project) => WAYS[project.options.way] ?? WAYS.plain;
