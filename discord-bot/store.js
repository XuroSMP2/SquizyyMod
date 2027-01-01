// Kleiner Speicher in einer JSON-Datei. Auf Railway muss dafür ein Volume eingehängt sein.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const dir = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || './data';
mkdirSync(dir, { recursive: true });
const file = join(dir, 'data.json');

export const data = { prices: {}, spawners: {}, spawnerBoard: null, vouches: {}, rulesMessage: null, roles: {}, rankBoard: null, priceVersion: 0, savedRanks: {}, panels: {}, links: {}, alarms: {}, portfolios: {}, plus: {}, plusSeen: [], voices: {}, design: 0, farmBoard: null, panelCount: 0, pending: [], lastSuggestion: '', giveaways: {}, channels: {}, announced: {}, board: null,
  ...(existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}) };

export function save() {
  writeFileSync(file + '.tmp', JSON.stringify(data, null, 2));
  renameSync(file + '.tmp', file);
}
