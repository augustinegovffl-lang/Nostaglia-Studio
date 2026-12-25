// "Only on this Mac": one switch that keeps every paid online service out, whatever keys are saved. The keys stay, so switching it
// off brings the services back.
import path from 'node:path';
import { dataDir, readJson, writeJson } from './storage.js';

const file = () => path.join(dataDir(), 'only-here.json');
export const onlyHere = () => readJson(file(), {}).on === true;
export function setOnlyHere(on) {
  writeJson(file(), { on: on === true });
  return onlyHere();
}
export function mayGoOnline() {
  if (onlyHere()) throw Object.assign(new Error('"Only on this Mac" is switched on'), { status: 400 });
}
