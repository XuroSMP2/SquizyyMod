// Preisverlauf der Items für das Diagramm. Eigene Datei, damit data.json klein bleibt.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dir } from './store.js';

const file = join(dir, 'history.json');
const DAYS = 30, MAX = 300;
let history = {};
try { if (existsSync(file)) history = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { console.warn(`Preisverlauf: ${e.message}`); }

// Nur Änderungen werden gespeichert: [Zeit, Preis].
export function record(items, now = Date.now()) {
  let changed = false;
  for (const { item, price } of items) {
    let points = Object.hasOwn(history, item) ? history[item] : (history[item] = []);
    if (points.at(-1)?.[1] === price) continue;
    points.push([now, price]);
    // Ein Punkt vor der Grenze bleibt, er ist der Preis am Anfang des Zeitraums.
    while (points.length > MAX || (points.length > 1 && points[1][0] < now - DAYS * 86_400_000)) points.shift();
    changed = true;
  }
  if (!changed) return;
  writeFileSync(file + '.tmp', JSON.stringify(history));
  renameSync(file + '.tmp', file);
}

export const points = item => Object.hasOwn(history, item) ? history[item] : [];

export function collect(market) {
  const run = () => market().then(stats => record(stats.items)).catch(e => console.warn(`Preisverlauf: ${e.message}`));
  run();
  setInterval(run, 10 * 60_000).unref();
}
