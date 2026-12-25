export const config = { path: '/meta' };
const STATS = 'https://raw.githubusercontent.com/GamerYTOG/nexosmp-stats/main/stats.json';

export default async () => {
  const r = await fetch(STATS);
  if (!r.ok) return new Response('', { status: 502 });
  const d = await r.json();
  const market = Object.fromEntries(d.items.map(i => [i[0], i[2]]));
  const open = d.orders.map(o => ({ ...o, open: o.amount - (o.delivered ?? 0) })).filter(o => o.open > 0);

  const orders = open.filter(o => market[o.item] > 0 && o.price > 2 * market[o.item])
    .sort((a, b) => b.price * b.open - a.price * a.open).slice(0, 10)
    .map(o => ({ item: o.item, price: o.price, market: market[o.item], open: o.open, max: Math.round(o.price * o.open) }));

  const flips = d.ah.filter(a => a.buyNow > 0 && a.ends > Date.now() / (a.ends > 1e12 ? 1 : 1000)).flatMap(a =>
    open.filter(o => o.item === a.item).map(o => ({ item: a.item, amount: a.amount, seller: a.seller, buy: a.buyNow,
      profit: Math.round(o.price * Math.min(a.amount, o.open) - a.buyNow) })))
    .filter(f => f.profit > 0).sort((a, b) => b.profit - a.profit).slice(0, 10);

  // Netlify liefert eine Stunde lang dieselbe Antwort aus (spart Credits).
  return Response.json({ updated: Date.now(), orders, flips },
    { headers: { 'Netlify-CDN-Cache-Control': 'public, durable, max-age=3600' } });
};
