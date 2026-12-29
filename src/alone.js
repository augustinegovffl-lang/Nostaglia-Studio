// "Only on this Mac": one switch that keeps every paid online service out, whatever keys are saved. The keys stay, so switching it
// off brings the services back.
import { AsyncLocalStorage } from 'node:async_hooks';
import path from 'node:path';
import { dataDir, readJson, writeJson } from './storage.js';

const file = () => path.join(dataDir(), 'only-here.json');
export const onlyHere = () => readJson(file(), {}).on === true;
export function setOnlyHere(on) {
  writeJson(file(), { on: on === true });
  return onlyHere();
}
// Work that nobody watches, such as the Autopilot, spends nothing unless somebody has allowed it. This holds for everything that the work
// starts, however deep inside, because every paid service asks here before it does anything.
//   limits   { why, but }: why nothing is spent, and which services may be asked all the same ('claude', 'voice'). Null: whatever a person
//            starts, who is asked in other places.
const spending = new AsyncLocalStorage();
export const withLimits = (limits, work) => spending.run(limits, work);
export const freeBecause = (service) => { const now = spending.getStore(); return now && !now.but?.includes(service) ? now.why : null; };
export const staysHere = (service) => onlyHere() || freeBecause(service) !== null;
export function mayGoOnline(service) {
  if (staysHere(service)) throw Object.assign(new Error(onlyHere() ? '"Only on this Mac" is switched on' : freeBecause(service)), { status: 400 });
}
