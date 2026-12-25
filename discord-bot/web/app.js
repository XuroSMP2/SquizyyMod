const $ = id => document.getElementById(id);
const TABS = { spawner: 'Spawner', auktionen: 'Auktionen', auftraege: 'Aufträge', flips: 'Flips', items: 'Itempreise', clans: 'Clans', top: 'Rangliste' };
let data = null;

const num = v => Number(v).toLocaleString('de-DE', { maximumFractionDigits: 2 });
const money = v => '$' + num(v);
const title = id => String(id).replace('minecraft:', '').split('_').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
const left = ends => {
  const m = Math.max(0, Math.round((ends - Date.now()) / 60000));
  return m >= 1440 ? `${Math.floor(m / 1440)} T ${Math.floor(m % 1440 / 60)} Std` : m >= 60 ? `${Math.floor(m / 60)} Std ${m % 60} Min` : `${m} Min`;
};
// Nur textContent: Namen und Titel stammen von anderen Spielern.
const el = (tag, className, ...children) => {
  const e = Object.assign(document.createElement(tag), { className });
  e.append(...children);
  return e;
};
const matches = (...values) => values.join(' ').toLowerCase().includes($('search').value.trim().toLowerCase());
const empty = () => el('p', 'empty', $('search').value ? 'Nichts gefunden. Probier einen anderen Suchbegriff.' : 'Gerade nichts da.');

// columns: [Überschrift, Zelle, CSS-Klasse]
function table(rows, columns) {
  if (!rows.length) return empty();
  const head = el('tr', '', ...columns.map(c => el('th', c[2] ?? '', c[0])));
  const body = rows.slice(0, 200).map((r, i) => el('tr', '', ...columns.map(c => el('td', c[2] ?? '', c[1](r, i)))));
  return el('div', 'scroll', el('table', '', el('thead', '', head), el('tbody', '', ...body)));
}

const views = {
  spawner() {
    const list = data.spawners.filter(s => matches(s.name));
    if (!list.length) return empty();
    const price = (label, value, className) => el('div', 'price ' + className, el('span', '', label), el('b', '', value || '–'));
    return el('div', 'board', ...list.map(s => el('article', '', el('h2', '', s.name), price('Wir kaufen', s.buy, 'buy'), price('Wir verkaufen', s.sell, 'sell'))));
  },
  auktionen: () => table(data.auctions.filter(a => matches(title(a.item), a.title ?? '', a.seller)), [
    ['Item', a => a.title ? `${a.title} (${title(a.item)})` : title(a.item)], ['Menge', a => num(a.amount), 'num'],
    ['Preis', a => money(a.price), 'num gold'], ['Art', a => a.buyNow ? 'Sofortkauf' : 'Gebot'], ['Verkäufer', a => a.seller], ['Endet in', a => left(a.ends), 'num']]),
  auftraege: () => table(data.orders.filter(o => matches(title(o.item), o.owner)), [
    ['Item', o => title(o.item)], ['Offen', o => num(o.open), 'num'], ['Pro Stück', o => money(o.price), 'num gold'],
    ['Marktpreis', o => o.market === null ? '–' : money(o.market), 'num'], ['Gesamt', o => money(o.price * o.open), 'num'], ['Auftraggeber', o => o.owner]]),
  flips: () => table(data.flips.filter(f => matches(title(f.item), f.seller)), [
    ['Item', f => title(f.item)], ['Menge', f => num(f.amount), 'num'], ['Kaufen für', f => money(f.buy), 'num'],
    ['Gewinn', f => '+' + money(f.profit), 'num up'], ['Verkäufer', f => f.seller]]),
  items: () => table(data.items.filter(i => matches(title(i.item), i.item)), [
    ['Item', i => title(i.item)], ['Marktpreis', i => money(i.price), 'num gold'], ['Grundpreis', i => money(i.base), 'num'],
    ['Änderung', i => {
      if (!(i.base > 0)) return '–';
      const p = (i.price / i.base - 1) * 100;
      return el('span', p > 0.5 ? 'up' : p < -0.5 ? 'down' : '', `${p > 0 ? '+' : ''}${p.toFixed(1).replace('.', ',')} %`);
    }, 'num']]),
  clans: () => table(data.clans.filter(c => matches(c.name, c.tag, c.leader)), [
    ['Clan', c => c.name], ['Kürzel', c => c.tag], ['Mitglieder', c => `${c.members} / ${c.max}`, 'num'], ['Leitung', c => c.leader]]),
  top() {
    const boards = Object.entries(data.top).map(([name, entries]) => {
      const rows = entries.map((e, i) => ({ ...e, place: i + 1 })).filter(e => matches(e.name));
      return el('article', '', el('h2', '', title(name)), table(rows, [['#', e => e.place, 'num'], ['Spieler', e => e.name], ['Wert', e => e.value, 'num gold']]));
    });
    return el('div', 'boards', ...boards);
  }
};

const current = () => Object.hasOwn(TABS, location.hash.slice(1)) ? location.hash.slice(1) : 'spawner';
function render() {
  const tab = current();
  $('tabs').replaceChildren(...Object.entries(TABS).map(([key, label]) => {
    const a = el('a', '', label);
    a.href = '#' + key;
    if (key === tab) a.setAttribute('aria-current', 'page');
    return a;
  }));
  if (data) $('view').replaceChildren(views[tab]());
}

async function load() {
  try {
    const r = await fetch('/api/market');
    if (!r.ok) throw new Error();
    data = await r.json();
    $('status').textContent = `Stand ${new Date(data.updated).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr, ${num(data.auctions.length)} Auktionen, ${num(data.orders.length)} Aufträge, ${num(data.players)} Spieler`;
    $('discord').hidden = !data.invite;
    if (data.invite) $('discord').href = data.invite;
    render();
  } catch { $('status').textContent = 'Marktdaten gerade nicht erreichbar. Neuer Versuch in einer Minute.'; }
}
$('search').oninput = render;
addEventListener('hashchange', render);
render();
load();
setInterval(() => { if (!document.hidden) load(); }, 60000);
