// Spawner-Gewinn, Market+, Portfolio und Preisalarm. Website und Discord teilen sich diese Daten.
import { data, save } from './store.js';
import { dropValue } from './suggest.js';
import { coins } from './order.js';
import { spawnerList } from './spawner.js';

// Geschätzte Mobs pro Stunde und Spawner. Über die Variable SPAWNER_RATE anpassbar.
export const rate = () => Number(process.env.SPAWNER_RATE) > 0 ? Number(process.env.SPAWNER_RATE) : 500;
const MAX_ALARMS = 20, FREE_ALARMS = 5, MAX_HOLDINGS = 50;
const MONTH = 30 * 86_400_000;

// Market+ ist ein Abo für Spielgeld. Das Team schaltet es nach der Zahlung frei.
export const plusPrice = () => process.env.PLUS_PRICE || '1m';
export const payTo = () => String(process.env.PLUS_PAY_TO ?? '').trim();
// Admins: Minecraft-Namen in der Variable ADMIN_NAMES, mit Komma getrennt.
export const isAdmin = owner => String(process.env.ADMIN_NAMES ?? '').toLowerCase().split(/[\s,]+/).filter(Boolean).includes(owner);
export const plusUntil = (owner, now = Date.now()) => data.plus[owner]?.until > now ? data.plus[owner].until : null;
export const isPlus = (owner, now = Date.now()) => isAdmin(owner) || plusUntil(owner, now) !== null;

/** Verlängert ab dem Ende des laufenden Abos, sonst ab jetzt. */
export function grantPlus(owner, months, name, now = Date.now()) {
  const until = (plusUntil(owner, now) ?? now) + Math.min(24, Math.max(1, Math.floor(months) || 1)) * MONTH;
  data.plus[owner] = { until, name };
  save();
  return until;
}

/** Ein Monat je voller Preis. Jede Meldung zählt nur einmal, auch wenn die Mod sie erneut schickt. */
export function payment(id, payer, amount) {
  if (!id || !/^\.?\w{3,16}$/.test(payer)) return { error: 'Ungültig.' };
  const months = Math.min(24, Math.floor(amount / (coins(plusPrice()) ?? 1_000_000)));
  if (!(months >= 1)) return { error: 'Zu wenig.' };
  const owner = ownerOfName(payer);
  if (data.plusSeen.includes(id)) return { until: plusUntil(owner) };
  data.plusSeen = [...data.plusSeen, id].slice(-200);
  const until = grantPlus(owner, months, payer);
  console.log(`Market+: ${payer} zahlt ${amount}, ${months} Monat(e)`);
  return { until, months };
}

export function removePlus(owner) {
  const had = Boolean(data.plus[owner]);
  delete data.plus[owner];
  save();
  return had;
}

export const plusList = (now = Date.now()) => Object.entries(data.plus).filter(([, p]) => p.until > now)
  .map(([owner, p]) => ({ owner, name: p.name, until: p.until })).sort((a, b) => a.until - b.until);

const spawnerId = s => s.name.toLowerCase();

/** Spawner mit Preisen als Zahl, Gewinn pro Stunde und Zeit, bis er sich bezahlt macht. */
export function spawnerInfo(items) {
  return spawnerList().map(s => {
    const id = spawnerId(s), drop = dropValue(id, items), sell = coins(s.sell), buy = coins(s.buy);
    const perHour = drop === null ? null : Math.round(drop * rate());
    return { id, name: s.name, buy: s.buy, sell: s.sell, buyValue: buy, sellValue: sell, perHour, perDay: perHour === null ? null : perHour * 24,
      paybackHours: perHour > 0 && sell > 0 ? Math.round(sell / perHour * 10) / 10 : null };
  });
}

/** "Netherite Ingot", "minecraft:elytra" oder "Skelett-Spawner" -> Schlüssel; null, wenn unbekannt. */
export function resolve(text, stats) {
  const raw = String(text ?? '').trim().toLowerCase().replace(/^(minecraft|spawner):/, '');
  const mob = raw.replace(/[\s-]*spawner$/, '').replace(/\s+/g, '-');
  const spawner = spawnerList().find(s => spawnerId(s) === mob);
  if (spawner) return 'spawner:' + mob;
  const id = raw.replace(/\s+/g, '_');
  return stats.items.some(i => i.item === id) ? id : null;
}

export const label = key => key.startsWith('spawner:')
  ? `${spawnerList().find(s => spawnerId(s) === key.slice(8))?.name ?? key.slice(8)}-Spawner`
  : key.split('_').map(w => w[0]?.toUpperCase() + w.slice(1)).join(' ');

/** Aktueller Wert pro Stück: Marktpreis, bei Spawnern der Verkaufspreis des Clans. */
export function value(key, stats) {
  if (key.startsWith('spawner:')) {
    const s = spawnerList().find(x => spawnerId(x) === key.slice(8));
    return coins(s?.sell) ?? coins(s?.buy);
  }
  const price = stats.items.find(i => i.item === key)?.price;
  return price >= 0 ? price : null;
}

/** Wer ist das? Verifizierte teilen Alarme und Portfolio zwischen Discord und Website. */
export const ownerOfDiscord = id => data.links[id]?.toLowerCase() ?? `d:${id}`;
export const ownerOfName = name => name.toLowerCase();
const discordOf = owner => owner.startsWith('d:') ? owner.slice(2)
  : Object.entries(data.links).find(([, mc]) => mc.toLowerCase() === owner)?.[0] ?? null;

// Wer sich erst später verifiziert, behält seine Einträge.
export function claim(discordId) {
  const mc = data.links[discordId]?.toLowerCase(), old = `d:${discordId}`;
  if (!mc) return;
  if (data.alarms[old]) { data.alarms[mc] = [...(data.alarms[mc] ?? []), ...data.alarms[old]].slice(0, MAX_ALARMS); delete data.alarms[old]; }
  if (data.portfolios[old]) { data.portfolios[mc] = { ...data.portfolios[old], ...data.portfolios[mc] }; delete data.portfolios[old]; }
  if (data.plus[old]) {
    data.plus[mc] = { until: Math.max(data.plus[old].until, data.plus[mc]?.until ?? 0), name: data.links[discordId] };
    delete data.plus[old];
  }
  save();
}

export function addAlarm(owner, item, price, stats) {
  const key = resolve(item, stats), target = coins(price);
  if (!key) return { error: 'Dieses Item kenne ich nicht.' };
  if (!(target > 0)) return { error: 'Der Preis muss eine Zahl sein, z. B. 250k.' };
  const now = value(key, stats);
  if (now === null) return { error: 'Dafür gibt es gerade keinen Preis.' };
  const list = (data.alarms[owner] ?? []).filter(a => a.item !== key);
  const max = isPlus(owner) ? MAX_ALARMS : FREE_ALARMS;
  if (list.length >= max) return { error: max === MAX_ALARMS ? `Höchstens ${max} Alarme.` : `Ohne Market+ höchstens ${max} Alarme, mit Market+ ${MAX_ALARMS}.` };
  const alarm = { item: key, target, below: target <= now, fired: null };
  data.alarms[owner] = [...list, alarm];
  save();
  return { alarm, now };
}

export function removeAlarm(owner, item, stats) {
  const key = resolve(item, stats) ?? item, list = data.alarms[owner] ?? [];
  data.alarms[owner] = list.filter(a => a.item !== key);
  save();
  return data.alarms[owner].length < list.length;
}

export const alarmList = (owner, stats) => (data.alarms[owner] ?? []).map(a => ({ ...a, name: label(a.item), now: value(a.item, stats) }));

/** Neu ausgelöste Alarme. Jeder meldet sich genau einmal. */
export function checkAlarms(stats, now = Date.now()) {
  const fired = [];
  for (const [owner, list] of Object.entries(data.alarms))
    for (const a of list) {
      const price = value(a.item, stats);
      if (a.fired || price === null || (a.below ? price > a.target : price < a.target)) continue;
      a.fired = { at: now, price };
      fired.push({ discord: discordOf(owner), name: label(a.item), target: a.target, below: a.below, price });
    }
  if (fired.length) save();
  return fired;
}

/** Anzahl 0 entfernt den Eintrag. */
export function setHolding(owner, item, amount, stats) {
  const key = resolve(item, stats), count = Math.floor(Number(amount));
  if (!key) return { error: 'Dieses Item kenne ich nicht.' };
  if (!(count >= 0 && count <= 1e9)) return { error: 'Die Anzahl muss zwischen 0 und 1 Milliarde liegen.' };
  const holdings = { ...data.portfolios[owner] };
  if (!count) delete holdings[key];
  else if (!holdings[key] && Object.keys(holdings).length >= MAX_HOLDINGS) return { error: `Höchstens ${MAX_HOLDINGS} Einträge.` };
  else holdings[key] = count;
  data.portfolios[owner] = holdings;
  save();
  return { key, count };
}

export function portfolio(owner, stats) {
  const spawners = spawnerInfo(stats.items);
  const rows = Object.entries(data.portfolios[owner] ?? {}).map(([item, amount]) => {
    const price = value(item, stats), spawner = item.startsWith('spawner:') && spawners.find(s => s.id === item.slice(8));
    return { item, name: label(item), amount, price, total: price === null ? null : price * amount,
      perHour: spawner?.perHour == null ? null : spawner.perHour * amount };
  }).sort((a, b) => (b.total ?? 0) - (a.total ?? 0));
  return { rows, total: rows.reduce((n, r) => n + (r.total ?? 0), 0), perHour: rows.reduce((n, r) => n + (r.perHour ?? 0), 0) };
}

/** Market+: Gewinner und Verlierer gegenüber dem Grundpreis, Auktionen unter Marktpreis. */
export function trends(stats, count = 10) {
  const price = new Map(stats.items.map(i => [i.item, i.price]));
  const moved = stats.items.filter(i => i.base > 0 && i.price > 0 && i.price !== i.base)
    .map(i => ({ item: i.item, price: i.price, base: i.base, percent: Math.round((i.price / i.base - 1) * 1000) / 10 }));
  const deals = stats.auctions.filter(a => a.buyNow && price.get(a.item) > 0 && a.buyNow < price.get(a.item) * a.amount)
    .map(a => ({ item: a.item, amount: a.amount, seller: a.seller, buyNow: a.buyNow, market: price.get(a.item) * a.amount, ends: a.ends,
      percent: Math.round((1 - a.buyNow / (price.get(a.item) * a.amount)) * 100) }));
  return { up: moved.filter(m => m.percent > 0).sort((a, b) => b.percent - a.percent).slice(0, count),
    down: moved.filter(m => m.percent < 0).sort((a, b) => a.percent - b.percent).slice(0, count),
    deals: deals.sort((a, b) => b.percent - a.percent).slice(0, count) };
}
