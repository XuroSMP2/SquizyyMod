// Merkt sich die Ränge jeder Person und gibt sie beim Wiederkommen zurück.
import { data, save } from './store.js';
import { ROLES, findRole } from './ranks.js';

// Team-Ränge kommen nicht automatisch zurück, sonst hätte ein entfernter Mod sie durch Neubeitritt wieder.
const STAFF = ['owner', 'admin', 'mod', 'team'];

export function remember(member) {
  if (member.partial || member.guild.id !== process.env.GUILD_ID) return;
  const keys = ROLES.map(r => r.key).filter(key => !STAFF.includes(key) && member.roles.cache.has(findRole(member.guild, key)?.id));
  if (String(data.savedRanks[member.id] ?? '') === String(keys)) return;
  if (keys.length) data.savedRanks[member.id] = keys;
  else delete data.savedRanks[member.id];
  save();
}

export async function restore(member) {
  if (member.guild.id !== process.env.GUILD_ID) return;
  const roles = (data.savedRanks[member.id] ?? []).map(key => findRole(member.guild, key)).filter(Boolean);
  if (roles.length) await member.roles.add(roles, 'Ränge nach Wiederbeitritt').catch(e => console.warn(`Ränge zurückgeben: ${e.message}`));
}

export function forget(userId) {
  delete data.savedRanks[userId];
  save();
}
