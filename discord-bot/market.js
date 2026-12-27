// Marktdaten für die Website, höchstens einmal pro Minute neu geladen.
const STATS = 'https://raw.githubusercontent.com/GamerYTOG/nexosmp-stats/main/stats.json';
let cache = null, loaded = 0, pending = null;

// Vom Clan festgelegter Termin (1.1.2027, 0 Uhr deutscher Zeit). Danach gilt wieder der Termin aus den Serverdaten.
const NEXT_META = Date.parse('2027-01-01T00:00:00+01:00');
export const nextMeta = (fromServer, now = Date.now()) => now < NEXT_META ? NEXT_META : fromServer ?? null;

export function shape(d, now = Date.now()) {
  const price = Object.fromEntries(d.items.map(i => [i[0], i[2]]));
  const orders = d.orders.map(o => ({ item: o.item, owner: o.owner, price: o.price, open: o.amount - (o.delivered ?? 0), market: price[o.item] ?? null }))
    .filter(o => o.open > 0).sort((a, b) => b.price * b.open - a.price * a.open);
  const auctions = d.ah.filter(a => a.ends > (a.ends > 1e12 ? now : now / 1000))
    .map(a => ({ item: a.item, title: a.title ?? null, amount: a.amount, seller: a.seller, ends: a.ends > 1e12 ? a.ends : a.ends * 1000,
      buyNow: a.buyNow || null, price: a.buyNow || a.bid || a.start }))
    .sort((a, b) => a.ends - b.ends);
  const flips = auctions.filter(a => a.buyNow).flatMap(a => orders.filter(o => o.item === a.item).map(o => ({ item: a.item, amount: a.amount,
    seller: a.seller, buy: a.buyNow, profit: Math.round(o.price * Math.min(a.amount, o.open) - a.buyNow) })))
    .filter(f => f.profit > 0).sort((a, b) => b.profit - a.profit).slice(0, 25);
  return {
    updated: now, players: d.registered,
    meta: { next: nextMeta(d.meta?.next), items: (d.meta?.items ?? []).map(m => ({ item: m.item, mult: m.mult, price: m.price })) }, auctions, orders, flips,
    items: d.items.filter(i => i[2] >= 0).map(i => ({ item: i[0], base: i[1], price: i[2] })),
    clans: d.clanlist.map(c => ({ name: c.name, tag: c.tag, max: c.max, members: c.members.length, leader: c.members.find(m => m.role === 'LEADER')?.name ?? '' }))
      .sort((a, b) => b.members - a.members),
    top: d.top
  };
}

export function market() {
  if (Date.now() - loaded < 60_000 && cache) return Promise.resolve(cache);
  pending ??= fetch(STATS, { signal: AbortSignal.timeout(10_000) })
    .then(async r => {
      if (!r.ok) throw new Error(`Marktdaten: ${r.status}`);
      cache = shape(await r.json());
      loaded = Date.now();
      return cache;
    })
    // Bei einem Ausfall die alten Daten weiter zeigen.
    .catch(e => { if (cache) return cache; throw e; })
    .finally(() => { pending = null; });
  return pending;
}
