// Things that come with the app, see public/composite/things: a 3D file, a small picture of it, and what is known about it, with who has made it. The first time
// somebody uses one it gets into their own library, like a file that they have added themselves. There it can be renamed, changed and put aside like any other.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listProfiles, needProfile, saveProfile } from '../library.js';
import { assetDir, keepThumb, layInTray, openTray, unpackTray } from '../shelf.js';
import { readJson } from '../storage.js';

const HERE = fileURLToPath(new URL('../../public/composite/things/', import.meta.url));
export const GAS_CAN = 'gas-can';
// What the app knows about one, or null: { id, name, type, description, tall, sink, facing, pours, from: { name, by, license, url, changed } }.
//   tall: metres.   sink: how high the grass is that grows around its foot, in metres.   facing: how far its wide side is turned past somebody who comes to it, so that it isn't
//   seen flat from the front, in degrees.   pours: when something runs out of it, { spout, opens }. spout: the point of its file at which that begins when it is
//   tipped, [x, y, z].   opens: how far the parts of its lid are turned when it is open, by their names in the file, [x, y, z] degrees each, in the order in which they open.
export const aboutThing = (id) => { const about = /^[\w-]+$/.test(id ?? '') ? readJson(path.join(HERE, id, 'thing.json'), null) : null; return about && { id, ...about }; };
// For the page: all of them, with a picture of each.
export const showThings = () => fs.readdirSync(HERE).map(aboutThing).filter(Boolean).map(({ id, name, type, picture, from }) => ({ id, name, type, url: `/composite/things/${id}/${picture}`, from }));

const isOne = (id) => (a) => a.app === id && !a.away;
export const inLibrary = (id) => { for (const profile of listProfiles()) { const asset = profile.assets?.find(isOne(id)); if (asset) return { profile, asset }; } return null; };
// The one in the library, which it is put into when it isn't there yet: { profile, asset }.
export async function ownThing(id) {
  const had = inLibrary(id);
  if (had) return had;
  const about = aboutThing(id);
  if (!about) throw Object.assign(new Error('That thing doesn\'t come with the app any more.'), { status: 404 });
  const dir = path.join(HERE, id);
  const tray = openTray().id;
  await layInTray(tray, about.file, fs.createReadStream(path.join(dir, about.file)));
  const { added, problems } = await unpackTray(tray, { type: about.type, name: about.name });
  if (!added.length) throw new Error(problems[0]?.why ?? 'It could not be read.');
  const [{ profile, asset }] = added;
  await keepThumb(profile, asset, fs.readFileSync(path.join(dir, about.picture)));
  const now = needProfile(profile);
  Object.assign(now, { tall: about.tall, description: about.description });
  Object.assign(now.assets.find((a) => a.id === asset), { app: id, maker: about.from, ...(about.pours && { pours: about.pours }) });
  saveProfile(now);
  return inLibrary(id);
}
export const fileOfThing = ({ profile, asset }) => path.join(assetDir(profile.id, asset.id), asset.original[0].file);

// How something that is brought to somebody stands beside the road. asset: as it is in the kit of a video. at: { side, far }, where.
const CAN = 0.42; // metres that a fuel can is tall, with its handle, when nobody knows it better
const COMES = [0.2, 3.2]; // from about there the viewer sees it first
export function broughtAs(asset, at) {
  const about = asset.app ? aboutThing(asset.app) : null;
  if (!about) return { tall: CAN, sink: undefined, grass: undefined, look: undefined };
  const comes = (Math.atan2(at.side - COMES[0], Math.max(0.3, at.far - COMES[1])) * 180) / Math.PI;
  const facing = Math.round(180 - about.facing - comes);
  return { tall: about.tall, sink: about.sink, grass: true, look: { facing: facing > 180 ? facing - 360 : facing } };
}
