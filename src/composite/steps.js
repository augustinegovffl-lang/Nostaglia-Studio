// How far a video that follows a plan has come, see project.direction in meeting.js. It is read off what somebody has decided, and never written down a
// second time, so it can't be out of date:
//   opening    they have said yes to the first picture of its first scene, exactly as it is now, see src/approval/look.js, or to that scene itself once it was made
//   movement   the way that they have kept in the movement test: 'a', 'b', 'c', or 'd' for the app alone, or null, see src/motion-test.js
//   ready      both. Before that nobody makes a scene of it by themselves, also not the Autopilot.
import path from 'node:path';
import { hasYes, staysAsItIs } from '../approval/look.js';
import { dataDir, readJson } from '../storage.js';

export function stepsOf(project) {
  if (!project.direction || !project.scenes?.[0]?.composite) return null;
  const opening = hasYes(project, project.scenes[0]) || staysAsItIs(project, project.scenes[0]);
  const movement = readJson(path.join(dataDir(), 'motion-test', 'roadside.json'), null)?.saved?.id ?? null;
  return { opening, movement, ready: opening && !!movement };
}
