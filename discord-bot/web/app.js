const $ = id => document.getElementById(id);
// Sprache: gespeicherte Wahl, sonst die des Browsers.
let lang = null;
try { lang = localStorage.getItem('lang'); } catch {}
lang ??= navigator.language.startsWith('de') ? 'de' : 'en';
const t = (de, en) => lang === 'de' ? de : en;
const locale = () => t('de-DE', 'en-GB');
const TABS = { start: ['Start', 'Home'], spawner: ['Spawner', 'Spawners'], auktionen: ['Auktionen', 'Auctions'], auftraege: ['Aufträge', 'Orders'],
  flips: ['Flips', 'Flips'], items: ['Itempreise', 'Item prices'], clans: ['Clans', 'Clans'], top: ['Rangliste', 'Leaderboard'], meins: ['Meins', 'Mine'] };
// Spawner heißen in den Daten deutsch.
const MOBS = { Eisengolem: 'Iron Golem', Diener: 'Vindicator', Hexe: 'Witch', 'Böe': 'Breeze', 'Plünderer': 'Pillager', 'Wither-Skelett': 'Wither Skeleton',
  Ertrunkener: 'Drowned', Schleim: 'Slime', Kuh: 'Cow', Skelettpferd: 'Skeleton Horse', Skelett: 'Skeleton', Spinne: 'Spider', Schwein: 'Pig', Schaf: 'Sheep' };
const mob = name => t(name, MOBS[name] ?? name);
let data = null, me = null;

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

const views = {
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
    return el('div', 'board', ...list.map(s => el('article', '', mobHead(s.name), el('h2', '', mob(s.name)), price(t('Wir kaufen', 'We buy'), s.buy, 'buy'), price(t('Wir verkaufen', 'We sell'), s.sell, 'sell'))));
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
    ['Item', i => named(i.item)], [t('Marktpreis', 'Market price'), i => money(i.price), 'num gold'], [t('Grundpreis', 'Base price'), i => money(i.base), 'num'],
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
    [t('Discord-Bot', 'Discord bot')], t('Der Bot speichert, was er für seine Aufgaben braucht: Discord-ID, verknüpfter Minecraft-Name, Ränge, Bewertungen mit Text, Giveaway-Teilnahmen und die Einstellungen eigener Talks. Er setzt deinen Ingame-Namen als Nickname. Das Team sieht Ticket-Verläufe samt Formularangaben, gelöschte Nachrichten, Beitritte und Rollenänderungen in eigenen Kanälen. Für Discord gilt zusätzlich die Datenschutzerklärung von Discord.',
      'The bot stores what it needs for its tasks: Discord ID, linked Minecraft name, ranks, ratings with text, giveaway entries and the settings of your own voice channels. It sets your in-game name as your nickname. The team sees ticket histories including form answers, deleted messages, joins and role changes in private channels. Discord’s own privacy policy applies as well.'),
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
    [t('Dein Konto', 'Your account')], t('Melde dich nur mit deinem eigenen Namen an und gib deinen Code niemandem.', 'Only sign in with your own name and never share your code.'),
    [t('Fairness', 'Fair use')], t('Die Seite nicht überlasten, nicht angreifen und nicht zum Betrügen nutzen. Bei Verstößen können wir den Zugang sperren.', 'Do not overload or attack the site or use it for scams. We may block access for violations.'))
};
const current = () => [TABS, legal].some(set => Object.hasOwn(set, location.hash.slice(1))) ? location.hash.slice(1) : 'start';
function render() {
  const tab = current();
  $('tabs').replaceChildren(...Object.entries(TABS).map(([key, label]) => {
    const a = el('a', '', t(...label));
    a.href = '#' + key;
    if (key === tab) a.setAttribute('aria-current', 'page');
    return a;
  }));
  $('status').hidden = Object.hasOwn(legal, tab);
  $('status').textContent = statusText();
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

async function load() {
  try {
    const r = await fetch('/api/market');
    if (!r.ok) throw new Error();
    data = await r.json();
    offline = false;
    $('discord').hidden = !data.invite;
    if (data.invite) $('discord').href = $('footDiscord').href = data.invite;
    render();
  } catch { offline = true; $('status').textContent = statusText(); }
}
function signedIn(name) {
  me = name;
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
