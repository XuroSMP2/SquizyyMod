// Item-Bilder für die Website: zur Laufzeit aus den Minecraft-Texturen geholt, keine Bilder im Projekt.
const TEXTURES = 'https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/26.4.1/assets/minecraft/textures/';

// Items, deren Textur anders heißt.
const OTHER = { enchanted_golden_apple: 'golden_apple', compass: 'compass_00', recovery_compass: 'recovery_compass_00', clock: 'clock_00',
  crossbow: 'crossbow_standby', light: 'light_15', magma_block: 'magma', snow_block: 'snow', sticky_piston: 'piston_top_sticky',
  smooth_quartz: 'quartz_block_bottom', smooth_sandstone: 'sandstone_top', smooth_red_sandstone: 'red_sandstone_top',
  dried_kelp_block: 'dried_kelp_side', petrified_oak_slab: 'oak_planks', heavy_weighted_pressure_plate: 'iron_block',
  light_weighted_pressure_plate: 'gold_block', moss_carpet: 'moss_block' };

// Mögliche Dateien in der Reihenfolge, in der sie probiert werden. Treppen, Stufen usw. zeigen ihren Grundblock.
export function paths(id) {
  const names = [OTHER[id] ?? id];
  // Betten und Banner haben keine flache Textur, ihre Wollfarbe erkennt man trotzdem.
  const colored = /^(.+)_(bed|banner)$/.exec(id);
  if (colored) names.push(`${colored[1]}_wool`);
  if (id.endsWith('_map')) names.push('filled_map', 'map');
  const smooth = /^(smooth_(?:quartz|sandstone|red_sandstone))_(?:stairs|slab)$/.exec(id);
  if (smooth) names.push(OTHER[smooth[1]]);
  const plain = id.replace(/^(waxed_|infested_)/, '');
  if (plain !== id) names.push(plain);
  const base = plain.replace(/_(stairs|slab|wall|fence_gate|fence|button|pressure_plate)$/, '');
  if (base !== plain) names.push(base, `${base}s`, `${base}_planks`, `${base}_block`);
  names.push(plain.replace(/_wood$/, '_log').replace(/_hyphae$/, '_stem').replace(/_carpet$/, '_wool').replace(/_pane$/, ''));
  return [...new Set(names)].flatMap(n => [`item/${n}.png`, `block/${n}.png`, `block/${n}_front.png`, `block/${n}_side.png`, `block/${n}_top.png`]);
}

const cache = new Map();
async function load(id) {
  for (const path of paths(id)) {
    const r = await fetch(TEXTURES + path, { signal: AbortSignal.timeout(8000) });
    if (r.ok) return Buffer.from(await r.arrayBuffer());
    // Nur "gibt es nicht" weiterprobieren; Störungen nicht als fehlend merken.
    if (r.status !== 404) throw new Error(`${r.status} ${path}`);
  }
  return null;
}

/** PNG des Items oder null, wenn es keine flache Textur gibt. */
export function itemImage(id) {
  if (!/^[a-z0-9_]{1,60}$/.test(id)) return Promise.resolve(null);
  if (!cache.has(id)) {
    // Begrenzt, damit erfundene Namen den Speicher nicht füllen.
    if (cache.size >= 3000) cache.delete(cache.keys().next().value);
    cache.set(id, load(id).catch(e => { console.warn(`Item-Bild ${id}: ${e.message}`); cache.delete(id); return null; }));
  }
  return cache.get(id);
}
