// Mob-Köpfe für die Spawner: Das Gesicht wird zur Laufzeit aus der Minecraft-Textur ausgeschnitten.
// So liegen keine Bilder von Mojang im Projekt, und Besucher laden alles von unserem Server.
import { PNG } from 'pngjs';

const TEXTURES = 'https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/1.21.4/assets/minecraft/textures/entity/';
const cube = [8, 8, 8, 8, 0, 0];
// [Quelle x, y, Breite, Höhe, Ziel x, y]: Schicht für Schicht übereinander.
const illager = [[8, 8, 8, 10, 0, 0], [26, 2, 2, 4, 3, 7]];
export const HEADS = {
  'skelett': ['skeleton/skeleton.png', [cube]],
  'wither-skelett': ['skeleton/wither_skeleton.png', [cube]],
  'zombie': ['zombie/zombie.png', [cube]],
  'ertrunkener': ['zombie/drowned.png', [cube]],
  'creeper': ['creeper/creeper.png', [cube]],
  'spinne': ['spider/spider.png', [[40, 12, 8, 8, 0, 0]]],
  'blaze': ['blaze.png', [cube]],
  'schleim': ['slime/slime.png', [cube, [6, 22, 6, 6, 1, 1], [34, 2, 2, 2, 1, 2], [34, 6, 2, 2, 5, 2], [33, 9, 1, 1, 4, 5]]],
  'kuh': ['cow/cow.png', [[6, 6, 8, 8, 0, 0]]],
  'schwein': ['pig/pig.png', [cube, [17, 17, 4, 3, 2, 4]]],
  'schaf': ['sheep/sheep.png', [[8, 8, 6, 6, 0, 0]]],
  'eisengolem': ['iron_golem/iron_golem.png', illager],
  'diener': ['illager/vindicator.png', illager],
  'plünderer': ['illager/pillager.png', illager],
  'hexe': ['witch.png', illager],
  'böe': ['breeze/breeze.png', [cube]],
  'shulker': ['shulker/shulker.png', [[6, 58, 6, 6, 0, 0]]],
  'skelettpferd': ['horse/horse_white.png', [[0, 20, 7, 5, 0, 3], [0, 30, 5, 5, 7, 3], [20, 17, 2, 3, 1, 0]]]
};

// Baut das Gesicht und vergrößert es scharfkantig auf ein quadratisches Bild.
export function face(texture, layers, size = 128) {
  const width = Math.max(...layers.map(l => l[4] + l[2])), height = Math.max(...layers.map(l => l[5] + l[3]));
  const small = new PNG({ width, height });
  small.data.fill(0);
  for (const [sx, sy, w, h, dx, dy] of layers) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const from = ((sy + y) * texture.width + sx + x) * 4;
      if (!texture.data[from + 3]) continue;
      const to = ((dy + y) * width + dx + x) * 4;
      texture.data.copy(small.data, to, from, from + 3);
      small.data[to + 3] = 255;
    }
  }
  const scale = Math.floor(size / Math.max(width, height));
  const left = Math.floor((size - width * scale) / 2), top = Math.floor((size - height * scale) / 2);
  const big = new PNG({ width: size, height: size });
  big.data.fill(0);
  for (let y = 0; y < height * scale; y++) for (let x = 0; x < width * scale; x++) {
    const from = (Math.floor(y / scale) * width + Math.floor(x / scale)) * 4;
    small.data.copy(big.data, ((top + y) * size + left + x) * 4, from, from + 4);
  }
  return PNG.sync.write(big);
}

// Emoji-Namen dürfen nur a-z, Zahlen und _ enthalten.
export const emojiName = id => 'mob_' + id.replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/\W/g, '_');

/** Lädt fehlende Köpfe als Server-Emojis hoch und gibt Spawner -> Emoji zurück. */
export async function headEmojis(guild, ids) {
  const found = {};
  const all = await guild.emojis?.fetch().catch(e => console.warn(`Emojis: ${e.message}`));
  if (!all) return found;
  let blocked = false;
  for (const id of ids.filter(id => Object.hasOwn(HEADS, id))) {
    const name = emojiName(id);
    let emoji = [...all.values()].find(e => e.name === name);
    if (!emoji && !blocked) {
      const image = await head(id);
      // Fehlt das Recht oder ist kein Platz frei, nicht für jeden Spawner erneut versuchen.
      if (image) emoji = await guild.emojis.create({ attachment: image, name })
        .catch(e => { blocked = true; console.warn(`Emoji ${name}: ${e.message}`); });
    }
    if (emoji) found[id] = `<:${emoji.name}:${emoji.id}>`;
  }
  return found;
}

const cache = new Map();
/** PNG des Mob-Kopfes, null bei unbekanntem Spawner oder wenn die Textur nicht erreichbar ist. */
export function head(id) {
  if (!Object.hasOwn(HEADS, id)) return Promise.resolve(null);
  if (!cache.has(id)) {
    const [path, layers] = HEADS[id];
    cache.set(id, fetch(TEXTURES + path, { signal: AbortSignal.timeout(8000) })
      .then(async r => {
        if (!r.ok) throw new Error(`${r.status} ${path}`);
        return face(PNG.sync.read(Buffer.from(await r.arrayBuffer())), layers);
      })
      .catch(e => { console.warn(`Mob-Kopf ${id}: ${e.message}`); cache.delete(id); return null; }));
  }
  return cache.get(id);
}
