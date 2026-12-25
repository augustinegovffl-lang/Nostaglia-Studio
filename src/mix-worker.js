// Mixing is a few seconds of hard work, so it happens beside the app and the page keeps getting answers.
import { parentPort, workerData } from 'node:worker_threads';
import { mixEpisode } from './mix.js';

parentPort.postMessage(await mixEpisode(workerData.plan, workerData.options));
