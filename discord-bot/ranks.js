// Alle Ränge aus der Mod plus die Server-Rollen. Rollen bekommen bewusst keine Rechte.
import { data, save } from './store.js';

const CLAN = process.env.CLAN_NAME || 'MRKET';

// Reihenfolge = Rang von oben nach unten. old: früherer Rollenname, der umbenannt wird.
export const ROLES = [
  { key: 'owner', name: '👑 OWNER', color: 0xffb627, info: 'Leitet den Clan', rank: true },
  { key: 'admin', name: '🛡️ ADMIN', color: 0xff4757, info: 'Verwaltet Server und Team', rank: true },
  { key: 'mod', name: '🔨 MOD', color: 0x3ea6ff, info: 'Sorgt für Ordnung', rank: true },
  { key: 'team', name: '⭐ TEAM', color: 0xff6bd6, info: 'Sieht Tickets und Team-Kanäle', old: 'Team' },
  { key: 'media', name: '🎬 MEDIA', color: 0xb06cff, info: 'Streamt und macht Videos', rank: true },
  { key: 'vip', name: '💎 VIP', color: 0x2ee6d6, info: 'Besondere Unterstützer', rank: true },
  { key: 'trusted', name: '✅ TRUSTED', color: 0x4ee39a, info: 'Geprüfte Händler, dürfen im trusted-market schreiben', rank: true, old: 'Trusted' },
  { key: 'clan', name: `⚔️ ${CLAN.toUpperCase()} CLAN`, color: 0x8f7bff, info: 'Clan-Mitglied', rank: true, old: `${CLAN} Clan` },
  { key: 'member', name: '🔓 MITGLIED', color: 0x99a0ad, info: 'Hat die Regeln akzeptiert', rank: true },
  { key: 'live', name: '🔔 Live Ping', color: 0x9146ff, info: 'Wird bei Streams gepingt', mentionable: true, old: 'Live Ping' }
];

export function findRole(guild, key) {
  const r = ROLES.find(x => x.key === key);
  return guild.roles.cache.get(data.roles[key]) ?? guild.roles.cache.find(x => x.name === r.name || x.name === r.old);
}

export async function ensureRoles(guild) {
  const out = {};
  for (const r of ROLES) {
    const style = { name: r.name, color: r.color, hoist: !['live', 'member'].includes(r.key), mentionable: Boolean(r.mentionable) };
    let role = findRole(guild, r.key);
    if (!role) role = await guild.roles.create({ ...style, permissions: [] });
    // Rollen über der Bot-Rolle darf er nicht ändern, dann bleiben sie wie sie sind.
    else await role.edit?.(style).catch(e => console.warn(`Rolle ${r.name}: ${e.message}`));
    data.roles[r.key] = role.id;
    out[r.key] = role;
  }
  save();
  await guild.roles.setPositions?.(ROLES.map((r, i) => ({ role: out[r.key].id, position: ROLES.length - i })))
    .catch(e => console.warn(`Reihenfolge der Rollen: ${e.message}`));
  return out;
}

export const rankText = roles => ROLES.filter(r => !['live', 'member'].includes(r.key)).map(r => `<@&${roles[r.key].id}>\n> ${r.info}`).join('\n\n');
