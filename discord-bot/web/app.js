const $ = id => document.getElementById(id);
// Sprache: gespeicherte Wahl, sonst die des Browsers.
let lang = null;
try { lang = localStorage.getItem('lang'); } catch {}
lang ??= navigator.language.startsWith('de') ? 'de' : 'en';
const t = (de, en) => lang === 'de' ? de : en;
const locale = () => t('de-DE', 'en-GB');
const TABS = { start: ['Start', 'Home'], spawner: ['Spawner', 'Spawners'], auktionen: ['Auktionen', 'Auctions'], auftraege: ['Aufträge', 'Orders'],
  flips: ['Flips', 'Flips'], items: ['Itempreise', 'Item prices'], plus: ['Market+', 'Market+'], portfolio: ['Portfolio', 'Portfolio'], alarme: ['Preisalarm', 'Price alerts'], admin: ['Admin', 'Admin'], clans: ['Clans', 'Clans'], top: ['Rangliste', 'Leaderboard'], meins: ['Meins', 'Mine'] };
// Spawner heißen in den Daten deutsch.
const MOBS = { Eisengolem: 'Iron Golem', Diener: 'Vindicator', Hexe: 'Witch', 'Böe': 'Breeze', 'Plünderer': 'Pillager', 'Wither-Skelett': 'Wither Skeleton',
  Ertrunkener: 'Drowned', Schleim: 'Slime', Kuh: 'Cow', Skelettpferd: 'Skeleton Horse', Skelett: 'Skeleton', Spinne: 'Spider', Schwein: 'Pig', Schaf: 'Sheep' };
const mob = name => t(name, MOBS[name] ?? name);
let data = null, me = null, mine = null;

const num = v => Number(v).toLocaleString(locale(), { maximumFractionDigits: 2 });
const money = v => '$' + num(v);
const title = id => String(id).replace('minecraft:', '').split('_').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
const left = ends => {
  const m = Math.max(0, Math.round((ends - Date.now()) / 60000));
  return m >= 1440 ? `${Math.floor(m / 1440)} ${t('T', 'd')} ${Math.floor(m % 1440 / 60)} ${t('Std', 'h')}` : m >= 60 ? `${Math.floor(m / 60)} ${t('Std', 'h')} ${m % 60} Min` : `${m} Min`;
};
// Nur textContent: Namen und Titel stammen von anderen Spielern.
const el = (tag, className, ...children) => {
  const e = Object.assign(document.createElement(tag), { className });
  e.append(...children);
  return e;
};
const matches = (...values) => values.join(' ').toLowerCase().includes($('search').value.trim().toLowerCase());
const empty = () => el('p', 'empty', $('search').value ? t('Nichts gefunden. Probier einen anderen Suchbegriff.', 'Nothing found. Try another search.') : t('Gerade nichts da.', 'Nothing here right now.'));

// columns: [Überschrift, Zelle, CSS-Klasse]
function table(rows, columns) {
  if (!rows.length) return empty();
  const head = el('tr', '', ...columns.map(c => el('th', c[2] ?? '', c[0])));
  const body = rows.slice(0, 200).map((r, i) => el('tr', '', ...columns.map(c => el('td', c[2] ?? '', c[1](r, i)))));
  return el('div', 'scroll', el('table', '', el('thead', '', head), el('tbody', '', ...body)));
}

// Buchstaben-Kachel als Item-Symbol, die Farbe hängt am Namen.
function slot(item) {
  const e = el('i', 'slot', title(item).split(' ').map(w => w[0]).join('').slice(0, 2));
  e.style.setProperty('--hue', [...item].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0));
  e.setAttribute('aria-hidden', 'true');
  return e;
}
// Jeder Spawner bekommt seinen eigenen Planeten, Farbe und Ring hängen am Namen.
function planet(name) {
  const h = [...name].reduce((n, c) => (n * 37 + c.charCodeAt(0)) % 997, 7);
  const e = el('i', 'planet' + (h % 3 ? '' : ' ringed'));
  e.style.setProperty('--hue', h % 360);
  e.setAttribute('aria-hidden', 'true');
  return e;
}
// Item-Bild; gibt es keins, bleibt die Buchstaben-Kachel.
function icon(item) {
  const img = el('img', 'itemimg');
  img.alt = '';
  img.loading = 'lazy';
  img.src = `/item/${encodeURIComponent(String(item).replace('minecraft:', '').toLowerCase())}.png`;
  img.onerror = () => img.replaceWith(slot(item));
  return img;
}
// Bild und Name in einer Tabellenzelle.
const named = (item, name = title(item)) => el('span', 'named', icon(item), name);
// Kopf des Mobs; ohne Bild bleibt der Planet.
function mobHead(name) {
  const img = el('img', 'mobhead');
  img.alt = '';
  img.src = `/head/${encodeURIComponent(name.toLowerCase())}.png`;
  img.onerror = () => img.replaceWith(planet(name));
  return img;
}
// Items mit den meisten Angeboten und Aufträgen.
function popular() {
  const count = {};
  for (const x of [...data.auctions, ...data.orders]) count[x.item] = (count[x.item] ?? 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([item]) => item);
}
function feed(heading, link, rows) {
  const more = el('a', '', t('Alle ansehen', 'View all'));
  more.href = '#' + link;
  return el('section', 'panel', el('div', 'head', el('h2', '', heading), more), rows.length ? el('ul', 'feed', ...rows) : empty());
}
const entry = (item, name, amount, price, who, sub) => el('li', '', icon(item), el('b', '', name), el('span', 'amount', 'x' + num(amount)),
  el('span', 'up', money(price)), el('span', 'who', who, el('small', '', sub)));

const dash = v => v === null || v === undefined ? '–' : money(v);
const hours = h => h === null ? '–' : h < 48 ? `${num(Math.round(h))} ${t('Std', 'h')}` : `${num(Math.round(h / 24))} ${t('Tage', 'days')}`;
const spawnerOf = key => data.spawners.find(s => 'spawner:' + s.id === key);
const keyName = key => key.startsWith('spawner:') ? `${mob(spawnerOf(key)?.name ?? key.slice(8))} Spawner` : title(key);
const keyIcon = key => key.startsWith('spawner:') ? mobHead(spawnerOf(key)?.name ?? key.slice(8)) : icon(key);
const worth = key => key.startsWith('spawner:') ? spawnerOf(key)?.sellValue ?? spawnerOf(key)?.buyValue ?? null : data.items.find(i => i.item === key)?.price ?? null;
// Name oder Schlüssel aus der Eingabe -> Schlüssel.
function keyOf(input) {
  const text = input.trim().toLowerCase();
  return allKeys().find(k => k === text || keyName(k).toLowerCase() === text) ?? input;
}
const allKeys = () => [...data.spawners.map(s => 'spawner:' + s.id), ...data.items.map(i => i.item)];
const itemLink = (key, name = keyName(key)) => {
  const b = el('button', 'named link', keyIcon(key), name);
  b.type = 'button';
  b.onclick = () => itemInfo(key);
  return b;
};
function field(label, name, attributes) {
  return el('label', '', el('span', '', label), Object.assign(el('input', ''), { name, required: true, ...attributes }));
}
const itemField = value => field('Item', 'item', { value: value ? keyName(value) : '', autocomplete: 'off', placeholder: t('z. B. Elytra', 'e.g. Elytra'), ...{} });

// Schreibt Alarm oder Portfolio und zeigt danach den neuen Stand.
async function change(body, message) {
  if (!me) { $('item').close(); return $('login').showModal(); }
  const r = await post('/api/mine', body);
  const answer = await r.json().catch(() => ({}));
  if (r.status === 401) { signedIn(null); return; }
  if (!r.ok) { if (message) message.textContent = t(answer.error ?? 'Das hat nicht geklappt.', 'That did not work. Check item and number.'); return; }
  mine = answer;
  if (message) message.textContent = t('Gespeichert.', 'Saved.');
  render();
}
function form(button, fields, send) {
  const message = el('p', 'message');
  message.setAttribute('role', 'status');
  const f = el('form', 'inline', ...fields, el('button', 'button', button), message);
  for (const input of f.querySelectorAll('input[name=item]')) input.setAttribute('list', 'allItems');
  f.onsubmit = e => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(f));
    send(values.item === undefined ? values : { ...values, item: keyOf(values.item) }, message);
  };
  return f;
}
const alarmForm = key => form(t('Alarm setzen', 'Set alert'), [...(key ? [hidden(key)] : [itemField()]),
  field(t('Zielpreis', 'Target price'), 'price', { placeholder: '250k', maxLength: 20 })], (v, m) => change({ action: 'alarm', ...v }, m));
const holdingForm = key => form(t('Ins Portfolio', 'Add to portfolio'), [...(key ? [hidden(key)] : [itemField()]),
  field(t('Anzahl (0 entfernt)', 'Amount (0 removes)'), 'amount', { type: 'number', min: 0, max: 1e9, step: 1 })], (v, m) => change({ action: 'holding', ...v }, m));
const hidden = key => Object.assign(el('input', ''), { type: 'hidden', name: 'item', value: key });
const fact = (label, value, className = '') => el('li', '', el('span', '', label), el('b', className, value));

// Preisverlauf als Stufenlinie: ein Preis gilt, bis er sich ändert.
const SVG = 'http://www.w3.org/2000/svg';
const shape = (tag, attributes) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
  return e;
};
const when = time => new Date(time).toLocaleString(locale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
function chart(points, now = Date.now()) {
  if (!points.length) return el('p', 'note', t('Der Verlauf wird ab jetzt gesammelt.', 'History is being collected from now on.'));
  const all = [...points, [now, points.at(-1)[1]]], W = 320, H = 110;
  const prices = all.map(p => p[1]), low = Math.min(...prices), high = Math.max(...prices), start = all[0][0], span = now - start || 1;
  const x = time => 2 + (time - start) / span * (W - 4), y = price => high === low ? H / 2 : H - 6 - (price - low) / (high - low) * (H - 12);
  const line = all.map(([time, price], i) => i ? `H${x(time).toFixed(1)}V${y(price).toFixed(1)}` : `M${x(time).toFixed(1)} ${y(price).toFixed(1)}`).join('');
  const first = all[0][1], last = all.at(-1)[1], percent = first > 0 ? (last / first - 1) * 100 : 0;
  const svg = shape('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img' });
  svg.setAttribute('aria-label', t(`Preisverlauf von ${money(first)} auf ${money(last)}`, `Price history from ${money(first)} to ${money(last)}`));
  const cursor = shape('line', { y1: 0, y2: H, class: 'cursor' });
  svg.append(shape('path', { d: `${line}V${H}H${x(start)}Z`, class: 'area' }), shape('path', { d: line, class: 'line' }), cursor);
  const readout = el('p', 'readout');
  const rest = () => {
    cursor.style.display = 'none';
    readout.replaceChildren(t(`Seit ${when(start)}: `, `Since ${when(start)}: `),
      el('b', percent > 0 ? 'up' : percent < 0 ? 'down' : '', `${percent > 0 ? '+' : ''}${num(Math.round(percent * 10) / 10)} %`));
  };
  svg.onpointermove = svg.onpointerdown = e => {
    const box = svg.getBoundingClientRect();
    const time = start + Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * span;
    const point = all.findLast(p => p[0] <= time) ?? all[0];
    cursor.setAttribute('x1', x(time));
    cursor.setAttribute('x2', x(time));
    cursor.style.display = '';
    readout.replaceChildren(`${when(time)}: `, el('b', 'gold', money(point[1])));
  };
  svg.onpointerleave = rest;
  rest();
  return el('div', '', el('div', 'range', el('span', '', `${t('Tief', 'Low')} ${money(low)}`), el('span', '', `${t('Hoch', 'High')} ${money(high)}`)), svg, readout);
}
function priceHistory(key) {
  const box = el('section', 'history', el('h3', '', t('Preisverlauf', 'Price history')));
  fetch('/api/history?item=' + encodeURIComponent(key)).then(r => r.ok ? r.json() : Promise.reject())
    .then(answer => box.append(chart(answer.points)))
    .catch(() => box.append(el('p', 'note', t('Verlauf gerade nicht erreichbar.', 'History is not available right now.'))));
  return box;
}

// Item-Info: Preise, Angebote und bei Spawnern, was wir für wie viele Stück zahlen.
function itemInfo(key) {
  const spawner = spawnerOf(key), item = data.items.find(i => i.item === key);
  if (!spawner && !item) return;
  const facts = el('ul', 'facts');
  const count = Object.assign(el('input', ''), { type: 'number', min: 1, max: 1e6, value: 1 });
  const fill = () => {
    const n = Math.max(1, Math.floor(Number(count.value) || 1)), times = v => v === null ? '–' : money(v * n);
    facts.replaceChildren(...(spawner ? [
      fact(t('Wir zahlen dir', 'We pay you'), times(spawner.buyValue), 'up'), fact(t('Du zahlst uns', 'You pay us'), times(spawner.sellValue), 'gold'),
      fact(t('Gewinn pro Stunde', 'Profit per hour'), times(spawner.perHour)), fact(t('Gewinn pro Tag', 'Profit per day'), times(spawner.perDay)),
      fact(t('Bezahlt sich nach', 'Pays off after'), hours(spawner.paybackHours))
    ] : [fact(t('Marktwert', 'Market value'), times(item.price), 'gold'), fact(t('Grundwert', 'Base value'), times(item.base))]));
  };
  count.oninput = fill;
  fill();
  const rows = (heading, list, line) => list.length ? [el('h3', '', heading), el('ul', 'facts', ...list.map(x => fact(...line(x))))] : [];
  const close = el('button', 'button ghost', t('Schließen', 'Close'));
  close.type = 'button';
  close.onclick = () => $('item').close();
  $('item').replaceChildren(el('h2', 'named', keyIcon(key), keyName(key)), el('label', '', el('span', '', t('Anzahl', 'Amount')), count), facts,
    ...(spawner ? [] : [priceHistory(key)]),
    ...(spawner ? [el('p', 'note', t(`Gewinn geschätzt mit ${data.rate} Mobs pro Stunde, ohne Looting, Drops zum Marktpreis.`, `Profit estimated at ${data.rate} mobs per hour, no looting, drops at market price.`))] : [
      ...rows(t('Günstigste Angebote, pro Stück', 'Cheapest offers, each'), data.auctions.filter(a => a.item === key && a.buyNow).sort((a, b) => a.buyNow / a.amount - b.buyNow / b.amount).slice(0, 5),
        a => [`${num(a.amount)}x ${a.seller}`, money(a.buyNow / a.amount)]),
      ...rows(t('Höchste Kaufaufträge', 'Highest buy orders'), data.orders.filter(o => o.item === key).sort((a, b) => b.price - a.price).slice(0, 5),
        o => [`${num(o.open)}x ${o.owner}`, money(o.price)])]),
    ...(me ? [alarmForm(key), holdingForm(key)] : [el('p', 'note', t('Melde dich an, um Preisalarm und Portfolio zu nutzen.', 'Sign in to use price alerts and your portfolio.'))]), close);
  if (!$('item').open) $('item').showModal();
}
const needLogin = () => el('p', 'empty', t('Melde dich mit deinem Code aus der Mod an. Verifizierst du dich im Discord mit /verify, siehst du dort denselben Stand.',
  'Sign in with your code from the mod. If you use /verify on Discord you see the same data there.'));
const profitTable = () => table(data.spawners.filter(s => matches(s.name, mob(s.name))).sort((a, b) => (b.perHour ?? -1) - (a.perHour ?? -1)), [
  ['Spawner', s => itemLink('spawner:' + s.id)], [t('Gewinn pro Stunde', 'Profit per hour'), s => dash(s.perHour), 'num up'],
  [t('Pro Tag', 'Per day'), s => dash(s.perDay), 'num'], [t('Bezahlt sich nach', 'Pays off after'), s => hours(s.paybackHours), 'num']]);
const move = list => table(list.filter(m => matches(title(m.item))), [['Item', m => itemLink(m.item)], [t('Preis', 'Price'), m => money(m.price), 'num gold'],
  [t('Änderung', 'Change'), m => el('span', m.percent > 0 ? 'up' : 'down', `${m.percent > 0 ? '+' : ''}${num(m.percent)} %`), 'num']]);

// Angebot für alle ohne laufendes Abo.
const offerCard = () => el('section', 'panel', el('h2', '', 'Market+'),
  el('p', '', t(`${data.offer.price} (Spielgeld) pro Monat: Trends, Schnäppchen und 20 statt 5 Preisalarme.`, `${data.offer.price} (in-game money) per month: trends, deals and 20 instead of 5 price alerts.`)),
  el('p', '', data.offer.payTo ? t(`Zahle im Spiel an ${data.offer.payTo}. Du wirst automatisch freigeschaltet, wenn der Empfänger online ist, sonst mach im Discord ein Ticket auf.`, `Pay ${data.offer.payTo} in game. You are unlocked automatically while the receiver is online, otherwise open a ticket on Discord.`)
    : t('Mach im Discord ein Ticket auf. Ein Admin schaltet dich nach der Zahlung frei.', 'Open a ticket on Discord. An admin unlocks you after payment.')),
  ...(me ? [] : [el('p', 'note', t('Schon Abonnent? Dann melde dich mit deinem Code aus der Mod an.', 'Already subscribed? Sign in with your code from the mod.'))]));

let subscribers = null;
async function admin(body) {
  const r = await (body ? post('/api/admin', body) : fetch('/api/admin'));
  const answer = await r.json().catch(() => ({}));
  if (r.ok) subscribers = answer.list;
  render();
  return r.ok ? '' : t(answer.error ?? 'Das hat nicht geklappt.', 'That did not work.');
}

const views = {
  admin() {
    if (!mine?.admin) return el('p', 'empty', t('Nur für Admins.', 'Admins only.'));
    if (!subscribers) { admin(); return el('p', 'empty', t('Lade...', 'Loading...')); }
    const grant = form(t('Freischalten', 'Unlock'), [field(t('Minecraft-Name', 'Minecraft name'), 'name', { maxLength: 17, autocomplete: 'off' }),
      field(t('Monate', 'Months'), 'months', { type: 'number', min: 1, max: 24, value: 1 })],
      async (v, message) => { message.textContent = await admin({ action: 'grant', name: v.name, months: v.months }) || t(`Freigeschaltet: ${v.name}`, `Unlocked: ${v.name}`); });
    const end = p => {
      const b = el('button', 'button ghost', t('Beenden', 'End'));
      b.type = 'button';
      b.onclick = () => confirm(t(`Market+ von ${p.name} beenden?`, `End Market+ for ${p.name}?`)) && admin({ action: 'revoke', name: p.name, owner: p.owner });
      return b;
    };
    return el('div', '', el('section', 'panel', el('h2', '', t('Market+ freischalten', 'Unlock Market+')), grant),
      el('h2', '', t('Laufende Abos', 'Active subscriptions')),
      table(subscribers, [[t('Spieler', 'Player'), p => p.name], [t('Bis', 'Until'), p => new Date(p.until).toLocaleDateString(locale())], ['', end]]));
  },
  plus() {
    const search = form(t('Item-Info öffnen', 'Open item info'), [itemField()], (v, m) => {
      if (!allKeys().includes(v.item)) m.textContent = t('Dieses Item kenne ich nicht.', 'I do not know this item.');
      else itemInfo(v.item);
    });
    return el('div', '', el('section', 'panel', search),
      el('h2', '', t('Spawner-Gewinn', 'Spawner profit')), profitTable(),
      el('p', 'note', t(`Geschätzt mit ${data.rate} Mobs pro Stunde und Spawner, ohne Looting.`, `Estimated at ${data.rate} mobs per hour and spawner, no looting.`)),
      ...(mine?.trends ? [
        el('p', 'note', mine.until ? t(`Market+ aktiv bis ${new Date(mine.until).toLocaleDateString(locale())}.`, `Market+ active until ${new Date(mine.until).toLocaleDateString(locale())}.`) : ''),
        el('h2', 'gap', t('Schnäppchen: Auktionen unter Marktwert', 'Deals: auctions below market value')),
        table(mine.trends.deals.filter(d => matches(title(d.item), d.seller)), [['Item', d => itemLink(d.item)], [t('Menge', 'Amount'), d => num(d.amount), 'num'],
          [t('Sofortkauf', 'Buy now'), d => money(d.buyNow), 'num gold'], [t('Ersparnis', 'You save'), d => `${d.percent} %`, 'num up'], [t('Verkäufer', 'Seller'), d => d.seller]]),
        el('h2', 'gap', t('Gestiegen (gegenüber Grundpreis)', 'Up (compared to base price)')), move(mine.trends.up),
        el('h2', 'gap', t('Gefallen', 'Down')), move(mine.trends.down)] : [offerCard()]));
  },
  portfolio() {
    if (!me) return needLogin();
    if (!mine) return el('p', 'empty', t('Lade...', 'Loading...'));
    const p = mine.portfolio;
    return el('div', '', el('div', 'stats', el('div', 'stat', el('span', '', t('Gesamtwert', 'Total value')), el('b', '', money(p.total))),
      el('div', 'stat', el('span', '', t('Spawner-Gewinn pro Stunde', 'Spawner profit per hour')), el('b', '', money(p.perHour)))),
      el('section', 'panel', holdingForm()),
      p.rows.length ? table(p.rows, [['Item', r => itemLink(r.item)], [t('Anzahl', 'Amount'), r => num(r.amount), 'num'],
        [t('Pro Stück', 'Each'), r => dash(r.price), 'num'], [t('Wert', 'Value'), r => dash(r.total), 'num gold']])
        : el('p', 'empty', t('Noch leer. Trag oben ein, was du besitzt.', 'Still empty. Add what you own above.')));
  },
  alarme() {
    if (!me) return needLogin();
    if (!mine) return el('p', 'empty', t('Lade...', 'Loading...'));
    const remove = a => {
      const b = el('button', 'button ghost', t('Löschen', 'Delete'));
      b.type = 'button';
      b.onclick = () => change({ action: 'alarm-remove', item: a.item });
      return b;
    };
    return el('div', '', el('section', 'panel', alarmForm(), el('p', 'note', t('Ausgelöste Alarme stehen hier. Mit /verify im Discord bekommst du zusätzlich eine DM.',
      'Triggered alerts show up here. With /verify on Discord you also get a direct message.'))),
      mine.alarms.length ? table(mine.alarms, [['Item', a => itemLink(a.item)], [t('Ziel', 'Target'), a => `${a.below ? '≤' : '≥'} ${money(a.target)}`, 'num gold'],
        [t('Jetzt', 'Now'), a => dash(worth(a.item)), 'num'], ['Status', a => a.fired ? el('span', 'up', t('Erreicht', 'Reached')) : t('Wartet', 'Waiting')], ['', remove]])
        : el('p', 'empty', t('Noch keine Alarme.', 'No alerts yet.')));
  },
  start() {
    const chips = popular().filter(i => matches(title(i))).map(item => {
      const b = el('button', 'chip', icon(item), title(item));
      b.onclick = () => { $('search').value = title(item); location.hash = 'items'; };
      return b;
    });
    const stat = (label, value, link) => {
      const a = el('a', 'stat', el('span', '', label), el('b', '', num(value)));
      a.href = '#' + link;
      return a;
    };
    const spawners = data.spawners.filter(s => matches(s.name, mob(s.name))).map(s => el('li', '', el('b', '', mobHead(s.name), mob(s.name)),
      el('span', 'up', s.buy || '–'), el('span', 'down', s.sell || '–')));
    const hero = el('section', 'hero', Object.assign(el('img', 'herologo'), { src: '/logo.webp', alt: '', width: 128, height: 128 }), el('h1', '', 'Nexo Market'), el('p', '', t('Alle Preise, Auktionen und Spawner deiner Galaxie.', 'All prices, auctions and spawners of your galaxy.')),
      el('div', 'actions', Object.assign(el('a', 'button', t('Spawner-Preise', 'Spawner prices')), { href: '#spawner' }),
        Object.assign(el('a', 'button ghost', t('Flips finden', 'Find flips')), { href: '#flips' })));
    const farm = data.farm.length && el('section', 'panel farm', el('h2', '', t('Wir kaufen automatische Farmen', 'We buy automatic farms')),
      el('p', '', t('Gerade besonders gesucht. Anbieten kannst du deine Farm per Ticket im Discord.', 'Most wanted right now. Offer your farm with a ticket on Discord.')),
      el('p', '', data.meta?.next ? `${t('Nächste Meta am', 'Next meta on')} ${new Date(data.meta.next).toLocaleDateString(locale())}.` : ''),
      table(data.farm.filter(f => matches(f.name, title(f.item))), [['Farm', f => named(f.item, t(f.name + '-Farm', title(f.item) + ' farm'))], ['Meta', f => '×' + f.mult, 'num gold']]));
    return el('div', 'start', ...($('search').value ? [] : [hero]), ...(farm ? [farm] : []),
      el('h2', '', t('Gefragte Items', 'Popular items')), chips.length ? el('div', 'chips', ...chips) : empty(),
      el('div', 'stats', stat(t('Auktionen', 'Auctions'), data.auctions.length, 'auktionen'), stat(t('Aufträge', 'Orders'), data.orders.length, 'auftraege'),
        stat(t('Spieler', 'Players'), data.players, 'top'), stat('Clans', data.clans.length, 'clans')),
      el('div', 'columns',
        feed(t('Auktionen, enden bald', 'Auctions ending soon'), 'auktionen', data.auctions.filter(a => matches(title(a.item), a.seller)).slice(0, 8)
          .map(a => entry(a.item, a.title ?? title(a.item), a.amount, a.price, a.seller, left(a.ends)))),
        feed(t('Größte Aufträge', 'Biggest orders'), 'auftraege', data.orders.filter(o => matches(title(o.item), o.owner)).slice(0, 8)
          .map(o => entry(o.item, title(o.item), o.open, o.price, o.owner, t('pro Stück', 'each'))))),
      el('section', 'panel', el('div', 'head', el('h2', '', t('Spawner-Handel', 'Spawner trade')), Object.assign(el('a', '', t('Alle ansehen', 'View all')), { href: '#spawner' })),
        spawners.length ? el('ul', 'ticker', el('li', 'label', el('b', '', 'Spawner'), el('span', '', t('Wir kaufen', 'We buy')), el('span', '', t('Wir verkaufen', 'We sell'))), ...spawners) : empty()));
  },
  spawner() {
    const list = data.spawners.filter(s => matches(s.name, mob(s.name)));
    if (!list.length) return empty();
    const price = (label, value, className) => el('div', 'price ' + className, el('span', '', label), el('b', '', value || '–'));
    return el('div', 'board', ...list.map(s => {
      const info = el('button', 'button ghost', t('Item-Info', 'Item info'));
      info.type = 'button';
      info.onclick = () => itemInfo('spawner:' + s.id);
      return el('article', '', mobHead(s.name), el('h2', '', mob(s.name)), price(t('Wir kaufen', 'We buy'), s.buy, 'buy'), price(t('Wir verkaufen', 'We sell'), s.sell, 'sell'),
        price(t('Gewinn/Std, ca.', 'Profit/h, approx.'), s.perHour === null ? '' : money(s.perHour), ''), info);
    }));
  },
  auktionen: () => table(data.auctions.filter(a => matches(title(a.item), a.title ?? '', a.seller)), [
    ['Item', a => named(a.item, a.title ? `${a.title} (${title(a.item)})` : title(a.item))], [t('Menge', 'Amount'), a => num(a.amount), 'num'],
    [t('Preis', 'Price'), a => money(a.price), 'num gold'], [t('Art', 'Type'), a => a.buyNow ? t('Sofortkauf', 'Buy now') : t('Gebot', 'Bid')],
    [t('Verkäufer', 'Seller'), a => a.seller], [t('Endet in', 'Ends in'), a => left(a.ends), 'num']]),
  auftraege: () => table(data.orders.filter(o => matches(title(o.item), o.owner)), [
    ['Item', o => named(o.item)], [t('Offen', 'Open'), o => num(o.open), 'num'], [t('Pro Stück', 'Each'), o => money(o.price), 'num gold'],
    [t('Marktpreis', 'Market price'), o => o.market === null ? '–' : money(o.market), 'num'], [t('Gesamt', 'Total'), o => money(o.price * o.open), 'num'],
    [t('Auftraggeber', 'Buyer'), o => o.owner]]),
  flips: () => table(data.flips.filter(f => matches(title(f.item), f.seller)), [
    ['Item', f => named(f.item)], [t('Menge', 'Amount'), f => num(f.amount), 'num'], [t('Kaufen für', 'Buy for'), f => money(f.buy), 'num'],
    [t('Gewinn', 'Profit'), f => '+' + money(f.profit), 'num up'], [t('Verkäufer', 'Seller'), f => f.seller]]),
  items: () => table(data.items.filter(i => matches(title(i.item), i.item)), [
    ['Item', i => itemLink(i.item)], [t('Marktpreis', 'Market price'), i => money(i.price), 'num gold'], [t('Grundpreis', 'Base price'), i => money(i.base), 'num'],
    [t('Änderung', 'Change'), i => {
      if (!(i.base > 0)) return '–';
      const p = (i.price / i.base - 1) * 100;
      return el('span', p > 0.5 ? 'up' : p < -0.5 ? 'down' : '', `${p > 0 ? '+' : ''}${p.toFixed(1).replace('.', t(',', '.'))} %`);
    }, 'num']]),
  meins() {
    if (!me) return el('p', 'empty', t('Melde dich mit deinem Code aus der Mod an, dann siehst du hier deine Auktionen und Aufträge.', 'Sign in with your code from the mod to see your auctions and orders here.'));
    const mine = name => String(name).toLowerCase() === me.toLowerCase();
    return el('div', '', el('h2', '', t('Deine Auktionen', 'Your auctions')), table(data.auctions.filter(a => mine(a.seller) && matches(title(a.item))), [
      ['Item', a => named(a.item)], [t('Menge', 'Amount'), a => num(a.amount), 'num'], [t('Preis', 'Price'), a => money(a.price), 'num gold'],
      [t('Endet in', 'Ends in'), a => left(a.ends), 'num']]),
      el('h2', 'gap', t('Deine Aufträge', 'Your orders')), table(data.orders.filter(o => mine(o.owner) && matches(title(o.item))), [
      ['Item', o => named(o.item)], [t('Offen', 'Open'), o => num(o.open), 'num'], [t('Pro Stück', 'Each'), o => money(o.price), 'num gold']]));
  },
  clans: () => table(data.clans.filter(c => matches(c.name, c.tag, c.leader)), [
    ['Clan', c => c.name], [t('Kürzel', 'Tag'), c => c.tag], [t('Mitglieder', 'Members'), c => `${c.members} / ${c.max}`, 'num'], [t('Leitung', 'Leader'), c => c.leader]]),
  top() {
    const boards = Object.entries(data.top).map(([name, entries]) => {
      const rows = entries.map((e, i) => ({ ...e, place: i + 1 })).filter(e => matches(e.name));
      return el('article', '', el('h2', '', title(name)), table(rows, [['#', e => e.place, 'num'], [t('Spieler', 'Player'), e => e.name], [t('Wert', 'Value'), e => e.value, 'num gold']]));
    });
    return el('div', 'boards', ...boards);
  }
};

// Rechtliches. Die Angaben zum Betreiber kommen aus Variablen bei Railway.
let owner = {};
const text = (heading, ...parts) => el('article', 'panel text', el('h2', '', heading),
  ...parts.map(p => Array.isArray(p) ? el('h3', '', p[0]) : el('p', '', p)));
const legal = {
  impressum: () => owner.name && owner.address && owner.email
    ? text(t('Impressum', 'Imprint'), [t('Angaben gemäß § 5 DDG', 'Information according to § 5 DDG (German law)')], owner.name, owner.address,
      [t('Kontakt', 'Contact')], owner.email, [t('Verantwortlich für den Inhalt', 'Responsible for the content')], owner.name)
    : text(t('Impressum', 'Imprint'), t('Die Angaben zum Betreiber werden noch ergänzt. Bis dahin erreichst du uns im Discord.', 'Operator details are still being added. Until then you can reach us on Discord.')),
  datenschutz: () => text(t('Datenschutz und Cookies', 'Privacy and cookies'),
    [t('Verantwortlich', 'Controller')], owner.name && owner.address && owner.email ? `${owner.name}, ${owner.address}, ${owner.email}` : t('Siehe Impressum.', 'See the imprint.'),
    [t('Cookie', 'Cookie')], t('Nur wenn du dich anmeldest, setzen wir das Cookie „nexo“. Es enthält deinen Minecraft-Namen mit einer Prüfsumme und gilt 30 Tage. Beim Abmelden wird es gelöscht. Es ist technisch nötig (§ 25 Abs. 2 TDDDG).',
      'Only when you sign in we set the cookie “nexo”. It holds your Minecraft name with a checksum and lasts 30 days. Signing out deletes it. It is technically necessary (§ 25 (2) TDDDG).'),
    [t('Speicher im Browser', 'Browser storage')], t('Dein Browser merkt sich deine Sprache und dass du den Cookie-Hinweis bestätigt hast. Kein Tracking, keine Analyse, keine Werbung. Die Schrift kommt von unserem eigenen Server.',
      'Your browser remembers your language and that you confirmed the cookie notice. No tracking, no analytics, no ads. The font is served from our own server.'),
    [t('Anmeldung mit der Mod', 'Sign-in with the mod')], t('Name und Code werden zur Prüfung an den Mod-Server (Netlify) geschickt. Diese Seite speichert den Code nicht. Gegen Code-Raten merkt sich der Server deine IP-Adresse kurz im Arbeitsspeicher.',
      'Name and code are sent to the mod server (Netlify) for checking. This site does not store the code. To stop code guessing, the server briefly keeps your IP address in memory.'),
    [t('Discord-Bot', 'Discord bot')], t('Der Bot speichert, was er für seine Aufgaben braucht: Discord-ID, verknüpfter Minecraft-Name, Ränge, Bewertungen mit Text, Giveaway-Teilnahmen, die Einstellungen eigener Talks sowie deine Preisalarme, dein Portfolio und die Laufzeit deines Market+-Abos (auch aus der Website). Er setzt deinen Ingame-Namen als Nickname. Das Team sieht Ticket-Verläufe samt Formularangaben, gelöschte Nachrichten, Beitritte und Rollenänderungen in eigenen Kanälen. Für Discord gilt zusätzlich die Datenschutzerklärung von Discord.',
      'The bot stores what it needs for its tasks: Discord ID, linked Minecraft name, ranks, ratings with text, giveaway entries, the settings of your own voice channels and your price alerts, portfolio and Market+ subscription period (also from the website). It sets your in-game name as your nickname. The team sees ticket histories including form answers, deleted messages, joins and role changes in private channels. Discord’s own privacy policy applies as well.'),
    [t('Zweck und Rechtsgrundlage', 'Purpose and legal basis')], t('Wir verarbeiten die Daten, um die Seite und den Clan-Server zu betreiben und Missbrauch zu verhindern (Art. 6 Abs. 1 lit. b und f DSGVO).',
      'We process the data to run the site and the clan server and to prevent abuse (Art. 6 (1) (b) and (f) GDPR).'),
    [t('Hosting und Datenquellen', 'Hosting and data sources')], t('Seite und Bot laufen bei Railway, die Mod-Anmeldung bei Netlify. Beide sind US-Anbieter und verarbeiten Verbindungsdaten wie die IP-Adresse, auch außerhalb der EU. Die Marktdaten mit Spielernamen stammen aus GamerYTOG/nexosmp-stats auf GitHub.',
      'Site and bot run on Railway, the mod sign-in on Netlify. Both are US providers and process connection data such as the IP address, also outside the EU. The market data with player names comes from GamerYTOG/nexosmp-stats on GitHub.'),
    [t('Speicherdauer', 'Retention')], t('Wir löschen Daten, wenn sie nicht mehr gebraucht werden oder du die Löschung verlangst.', 'We delete data when it is no longer needed or when you ask us to.'),
    [t('Deine Rechte', 'Your rights')], t('Du kannst Auskunft, Berichtigung, Löschung, Einschränkung und Übertragung deiner Daten verlangen und der Verarbeitung widersprechen. Schreib uns per Ticket im Discord oder an den Kontakt im Impressum. Du kannst dich auch bei einer Datenschutz-Aufsichtsbehörde beschweren, in Nordrhein-Westfalen bei der LDI NRW.',
      'You can ask for access, correction, deletion, restriction and transfer of your data and object to the processing. Write us a ticket on Discord or use the contact in the imprint. You can also complain to a data protection authority, in North Rhine-Westphalia the LDI NRW.')),
  bedingungen: () => text(t('Nutzungsbedingungen', 'Terms of use'),
    t('Nexo Market ist eine kostenlose Fanseite. Sie gehört weder zu Mojang oder Microsoft noch zum NexoSMP-Server.', 'Nexo Market is a free fan site. It is not part of Mojang, Microsoft or the NexoSMP server.'),
    [t('Preise', 'Prices')], t('Alle Preise sind Spielgeld im Spiel und ohne Gewähr. Sie können veraltet oder falsch sein. Ein Handel kommt nur zwischen den Spielern zustande.', 'All prices are in-game play money and without guarantee. They may be outdated or wrong. Trades are only between players.'),
    ['Market+'], t('Market+ kostet ausschließlich Spielgeld im Spiel, niemals echtes Geld. Es läuft nach 30 Tagen je Monat von selbst aus.', 'Market+ costs in-game money only, never real money. Each month runs for 30 days and ends by itself.'),
    [t('Dein Konto', 'Your account')], t('Melde dich nur mit deinem eigenen Namen an und gib deinen Code niemandem.', 'Only sign in with your own name and never share your code.'),
    [t('Fairness', 'Fair use')], t('Die Seite nicht überlasten, nicht angreifen und nicht zum Betrügen nutzen. Bei Verstößen können wir den Zugang sperren.', 'Do not overload or attack the site or use it for scams. We may block access for violations.'))
};
const current = () => [TABS, legal].some(set => Object.hasOwn(set, location.hash.slice(1))) ? location.hash.slice(1) : 'start';
function render() {
  const tab = current();
  // Ein angefangenes Formular nicht unter den Fingern wegzeichnen.
  const typing = document.activeElement?.closest?.('#view form') && document.activeElement.tagName === 'INPUT';
  $('tabs').replaceChildren(...Object.entries(TABS).filter(([key]) => key !== 'admin' || mine?.admin).map(([key, label]) => {
    const reached = key === 'alarme' ? mine?.alarms.filter(x => x.fired).length : 0;
    const a = el('a', '', t(...label) + (reached ? ` (${reached})` : ''));
    a.href = '#' + key;
    if (key === tab) a.setAttribute('aria-current', 'page');
    return a;
  }));
  $('status').hidden = Object.hasOwn(legal, tab);
  $('status').textContent = statusText();
  if (typing) return;
  if (legal[tab]) $('view').replaceChildren(legal[tab]());
  else if (data) $('view').replaceChildren(views[tab]());
  else $('view').replaceChildren();
}

let offline = false;
function statusText() {
  if (offline) return t('Marktdaten gerade nicht erreichbar. Neuer Versuch in einer Minute.', 'Market data unavailable right now. Retrying in a minute.');
  if (!data) return t('Lade Marktdaten...', 'Loading market data...');
  const time = new Date(data.updated).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  return t(`Stand ${time} Uhr, ${num(data.auctions.length)} Auktionen, ${num(data.orders.length)} Aufträge, ${num(data.players)} Spieler`,
    `Updated ${time}, ${num(data.auctions.length)} auctions, ${num(data.orders.length)} orders, ${num(data.players)} players`);
}

// Feste Texte aus der HTML-Datei; die deutsche Fassung wird beim ersten Mal gemerkt.
function translate() {
  document.documentElement.lang = lang;
  for (const e of document.querySelectorAll('[data-en]')) {
    if (e.tagName === 'INPUT') {
      e.dataset.de ??= e.placeholder;
      e.placeholder = e.ariaLabel = t(e.dataset.de, e.dataset.en);
    } else {
      e.dataset.de ??= e.textContent;
      e.textContent = t(e.dataset.de, e.dataset.en);
    }
  }
  $('lang').textContent = t('English', 'Deutsch');
  $('lang').lang = t('en', 'de');
}

async function loadMine() {
  if (!me) return;
  try {
    const r = await fetch('/api/mine');
    if (r.ok) { mine = await r.json(); render(); }
  } catch {}
}
async function load() {
  try {
    const r = await fetch('/api/market');
    if (!r.ok) throw new Error();
    data = await r.json();
    $('allItems').replaceChildren(...allKeys().map(k => Object.assign(document.createElement('option'), { value: keyName(k) })));
    loadMine();
    offline = false;
    $('discord').hidden = !data.invite;
    if (data.invite) $('discord').href = $('footDiscord').href = data.invite;
    render();
  } catch { offline = true; $('status').textContent = statusText(); }
}
function signedIn(name) {
  me = name;
  mine = null;
  subscribers = null;
  loadMine();
  $('account').textContent = me ? `✓ ${me}` : t('Anmelden', 'Sign in');
  $('account').title = me ? t('Abmelden', 'Sign out') : '';
  render();
}
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
$('account').onclick = async () => {
  if (!me) return $('login').showModal();
  if (confirm(t(`${me} abmelden?`, `Sign out ${me}?`)) && (await post('/api/logout', {})).ok) signedIn(null);
};
$('loginForm').onsubmit = async e => {
  if (e.submitter?.value !== 'go') return;
  e.preventDefault();
  $('loginError').textContent = t('Prüfe...', 'Checking...');
  try {
    const r = await post('/api/login', Object.fromEntries(new FormData(e.target)));
    const answer = await r.json();
    const english = { 401: 'Wrong name or code.', 429: 'Too many attempts. Wait a minute.', 502: 'The mod server is unavailable right now.' };
    if (!r.ok) return void ($('loginError').textContent = t(answer.error, english[r.status] ?? 'Sign-in failed.'));
    e.target.reset();
    $('loginError').textContent = '';
    $('login').close();
    location.hash = 'meins';
    signedIn(answer.name);
  } catch { $('loginError').textContent = t('Keine Verbindung. Versuch es nochmal.', 'No connection. Try again.'); }
};
fetch('/api/me').then(r => r.json()).then(r => signedIn(r.name)).catch(() => {});

// Cookie-Hinweis, bis er einmal bestätigt wurde.
let seenCookies = false;
try { seenCookies = localStorage.getItem('cookies') === 'ok'; } catch {}
$('cookies').hidden = seenCookies;
$('cookies').querySelector('button').onclick = () => {
  $('cookies').hidden = true;
  try { localStorage.setItem('cookies', 'ok'); } catch {}
};
$('lang').onclick = () => {
  lang = t('en', 'de');
  try { localStorage.setItem('lang', lang); } catch {}
  translate();
  signedIn(me);
};
translate();
$('search').oninput = render;
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
fetch('/api/legal').then(r => r.json()).then(r => { owner = r; render(); }).catch(() => {});
render();
load();
setInterval(() => { if (!document.hidden) load(); }, 60000);
