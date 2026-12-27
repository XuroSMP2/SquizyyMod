const $ = id => document.getElementById(id);
const TABS = { start: 'Start', spawner: 'Spawner', auktionen: 'Auktionen', auftraege: 'Aufträge', flips: 'Flips', items: 'Itempreise', clans: 'Clans', top: 'Rangliste', meins: 'Meins' };
let data = null, me = null;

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
// Items mit den meisten Angeboten und Aufträgen.
function popular() {
  const count = {};
  for (const x of [...data.auctions, ...data.orders]) count[x.item] = (count[x.item] ?? 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([item]) => item);
}
function feed(heading, link, rows) {
  const more = el('a', '', 'Alle ansehen');
  more.href = '#' + link;
  return el('section', 'panel', el('div', 'head', el('h2', '', heading), more), rows.length ? el('ul', 'feed', ...rows) : empty());
}
const entry = (item, name, amount, price, who, sub) => el('li', '', slot(item), el('b', '', name), el('span', 'amount', 'x' + num(amount)),
  el('span', 'up', money(price)), el('span', 'who', who, el('small', '', sub)));

const views = {
  start() {
    const chips = popular().filter(i => matches(title(i))).map(item => {
      const b = el('button', 'chip', slot(item), title(item));
      b.onclick = () => { $('search').value = title(item); location.hash = 'items'; };
      return b;
    });
    const stat = (label, value, link) => {
      const a = el('a', 'stat', el('span', '', label), el('b', '', num(value)));
      a.href = '#' + link;
      return a;
    };
    const spawners = data.spawners.filter(s => matches(s.name)).map(s => el('li', '', el('b', '', planet(s.name), s.name),
      el('span', 'up', s.buy || '–'), el('span', 'down', s.sell || '–')));
    const hero = el('section', 'hero', el('h1', '', 'Nexo Market'), el('p', '', 'Alle Preise, Auktionen und Spawner deiner Galaxie.'),
      el('div', 'actions', Object.assign(el('a', 'button', 'Spawner-Preise'), { href: '#spawner' }),
        Object.assign(el('a', 'button ghost', 'Flips finden'), { href: '#flips' })));
    const farm = data.farm.length && el('section', 'panel farm', el('h2', '', 'Wir kaufen automatische Farmen'),
      el('p', '', 'Gerade besonders gesucht. Anbieten kannst du deine Farm per Ticket im Discord.'),
      el('p', '', data.meta?.next ? `Nächste Meta am ${new Date(data.meta.next).toLocaleDateString('de-DE')}.` : ''),
      table(data.farm.filter(f => matches(f.name)), [['Farm', f => f.name + '-Farm'], ['Meta', f => '×' + f.mult, 'num gold']]));
    return el('div', 'start', ...($('search').value ? [] : [hero]), ...(farm ? [farm] : []),
      el('h2', '', 'Gefragte Items'), chips.length ? el('div', 'chips', ...chips) : empty(),
      el('div', 'stats', stat('Auktionen', data.auctions.length, 'auktionen'), stat('Aufträge', data.orders.length, 'auftraege'),
        stat('Spieler', data.players, 'top'), stat('Clans', data.clans.length, 'clans')),
      el('div', 'columns',
        feed('Auktionen, enden bald', 'auktionen', data.auctions.filter(a => matches(title(a.item), a.seller)).slice(0, 8)
          .map(a => entry(a.item, a.title ?? title(a.item), a.amount, a.price, a.seller, left(a.ends)))),
        feed('Größte Aufträge', 'auftraege', data.orders.filter(o => matches(title(o.item), o.owner)).slice(0, 8)
          .map(o => entry(o.item, title(o.item), o.open, o.price, o.owner, 'pro Stück')))),
      el('section', 'panel', el('div', 'head', el('h2', '', 'Spawner-Handel'), Object.assign(el('a', '', 'Alle ansehen'), { href: '#spawner' })),
        spawners.length ? el('ul', 'ticker', el('li', 'label', el('b', '', 'Spawner'), el('span', '', 'Wir kaufen'), el('span', '', 'Wir verkaufen')), ...spawners) : empty()));
  },
  spawner() {
    const list = data.spawners.filter(s => matches(s.name));
    if (!list.length) return empty();
    const price = (label, value, className) => el('div', 'price ' + className, el('span', '', label), el('b', '', value || '–'));
    return el('div', 'board', ...list.map(s => el('article', '', planet(s.name), el('h2', '', s.name), price('Wir kaufen', s.buy, 'buy'), price('Wir verkaufen', s.sell, 'sell'))));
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
  meins() {
    if (!me) return el('p', 'empty', 'Melde dich mit deinem Code aus der Mod an, dann siehst du hier deine Auktionen und Aufträge.');
    const mine = name => String(name).toLowerCase() === me.toLowerCase();
    return el('div', '', el('h2', '', 'Deine Auktionen'), table(data.auctions.filter(a => mine(a.seller) && matches(title(a.item))), [
      ['Item', a => title(a.item)], ['Menge', a => num(a.amount), 'num'], ['Preis', a => money(a.price), 'num gold'], ['Endet in', a => left(a.ends), 'num']]),
      el('h2', 'gap', 'Deine Aufträge'), table(data.orders.filter(o => mine(o.owner) && matches(title(o.item))), [
      ['Item', o => title(o.item)], ['Offen', o => num(o.open), 'num'], ['Pro Stück', o => money(o.price), 'num gold']]));
  },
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

// Rechtliches. Die Angaben zum Betreiber kommen aus Variablen bei Railway.
let owner = {};
const text = (heading, ...parts) => el('article', 'panel text', el('h2', '', heading),
  ...parts.map(p => Array.isArray(p) ? el('h3', '', p[0]) : el('p', '', p)));
const legal = {
  impressum: () => owner.name && owner.address && owner.email
    ? text('Impressum', ['Betreiber dieser Seite'], owner.name, owner.address, ['Kontakt'], owner.email)
    : text('Impressum', 'Die Angaben zum Betreiber werden noch ergänzt. Bis dahin erreichst du uns im Discord.'),
  datenschutz: () => text('Datenschutz',
    ['Cookie und Speicher'], 'Nach dem Anmelden setzen wir ein Cookie mit deinem Minecraft-Namen, gültig 30 Tage. Beim Abmelden wird es gelöscht. Dein Browser merkt sich außerdem, dass du den Cookie-Hinweis bestätigt hast. Kein Tracking, keine Werbung.',
    ['Anmeldung mit der Mod'], 'Name und Code werden zur Prüfung an den Mod-Server (Netlify) geschickt. Diese Seite speichert den Code nicht. Gegen Code-Raten merkt sich der Server deine IP-Adresse kurz im Arbeitsspeicher.',
    ['Discord-Bot'], 'Der Bot speichert, was er für seine Aufgaben braucht: Discord-ID, verknüpfter Minecraft-Name, Ränge, Bewertungen und Giveaway-Teilnahmen. Ticket-Verläufe werden in einem Team-Kanal abgelegt.',
    ['Hosting und Daten'], 'Die Seite läuft bei Railway, das dabei Verbindungsdaten wie die IP-Adresse verarbeitet. Die Marktdaten mit Spielernamen stammen aus GamerYTOG/nexosmp-stats auf GitHub.',
    ['Deine Rechte'], 'Du kannst Auskunft über deine Daten oder ihre Löschung verlangen. Schreib uns dafür im Discord ein Ticket oder nutze den Kontakt im Impressum.'),
  bedingungen: () => text('Nutzungsbedingungen',
    'Nexo Market ist eine kostenlose Fanseite. Sie gehört weder zu Mojang oder Microsoft noch zum NexoSMP-Server.',
    ['Preise'], 'Alle Preise sind Spielgeld im Spiel und ohne Gewähr. Sie können veraltet oder falsch sein. Ein Handel kommt nur zwischen den Spielern zustande.',
    ['Dein Konto'], 'Melde dich nur mit deinem eigenen Namen an und gib deinen Code niemandem.',
    ['Fairness'], 'Die Seite nicht überlasten, nicht angreifen und nicht zum Betrügen nutzen. Bei Verstößen können wir den Zugang sperren.')
};
const current = () => [TABS, legal].some(set => Object.hasOwn(set, location.hash.slice(1))) ? location.hash.slice(1) : 'start';
function render() {
  const tab = current();
  $('tabs').replaceChildren(...Object.entries(TABS).map(([key, label]) => {
    const a = el('a', '', label);
    a.href = '#' + key;
    if (key === tab) a.setAttribute('aria-current', 'page');
    return a;
  }));
  $('status').hidden = Object.hasOwn(legal, tab);
  if (legal[tab]) $('view').replaceChildren(legal[tab]());
  else if (data) $('view').replaceChildren(views[tab]());
  else $('view').replaceChildren();
}

async function load() {
  try {
    const r = await fetch('/api/market');
    if (!r.ok) throw new Error();
    data = await r.json();
    $('status').textContent = `Stand ${new Date(data.updated).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr, ${num(data.auctions.length)} Auktionen, ${num(data.orders.length)} Aufträge, ${num(data.players)} Spieler`;
    $('discord').hidden = !data.invite;
    if (data.invite) $('discord').href = $('footDiscord').href = data.invite;
    render();
  } catch { $('status').textContent = 'Marktdaten gerade nicht erreichbar. Neuer Versuch in einer Minute.'; }
}
function signedIn(name) {
  me = name;
  $('account').textContent = me ? `✓ ${me}` : 'Anmelden';
  $('account').title = me ? 'Abmelden' : '';
  render();
}
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
$('account').onclick = async () => {
  if (!me) return $('login').showModal();
  if (confirm(`${me} abmelden?`) && (await post('/api/logout', {})).ok) signedIn(null);
};
$('loginForm').onsubmit = async e => {
  if (e.submitter?.value !== 'go') return;
  e.preventDefault();
  $('loginError').textContent = 'Prüfe...';
  try {
    const r = await post('/api/login', Object.fromEntries(new FormData(e.target)));
    const answer = await r.json();
    if (!r.ok) return void ($('loginError').textContent = answer.error);
    e.target.reset();
    $('loginError').textContent = '';
    $('login').close();
    location.hash = 'meins';
    signedIn(answer.name);
  } catch { $('loginError').textContent = 'Keine Verbindung. Versuch es nochmal.'; }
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
$('search').oninput = render;
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
fetch('/api/legal').then(r => r.json()).then(r => { owner = r; render(); }).catch(() => {});
render();
load();
setInterval(() => { if (!document.hidden) load(); }, 60000);
