// Merkt sich die Ränge jeder Person und gibt sie beim Wiederkommen zurück.
import { data, save } from './store.js';
import { ROLES, findRole } from './ranks.js';

// Team-Ränge kommen nicht automatisch zurück, sonst hätte ein entfernter Mod sie durch Neubeitritt wieder.
const STAFF = ['owner', 'admin', 'mod', 'team'];

export function remember(member) {
  if (member.partial || member.guild.id !== process.env.GUILD_ID) return;
  const saved = data.savedRanks[member.id] ?? [];
  // Fehlt eine Rolle gerade ganz auf dem Server, bleibt der gemerkte Rang stehen, bis /setup sie neu anlegt.
  const keys = ROLES.map(r => r.key).filter(key => {
    const role = findRole(member.guild, key);
    return !STAFF.includes(key) && (role ? member.roles.cache.has(role.id) : saved.includes(key));
  });
  if (String(data.savedRanks[member.id] ?? '') === String(keys)) return;
  if (keys.length) data.savedRanks[member.id] = keys;
  else delete data.savedRanks[member.id];
  save();
}

export async function restore(member) {
  if (member.guild.id !== process.env.GUILD_ID) return false;
  const roles = (data.savedRanks[member.id] ?? []).map(key => findRole(member.guild, key))
    .filter(role => role && !member.roles.cache.has(role.id));
  if (!roles.length) return false;
  return member.roles.add(roles, 'Gemerkte Ränge zurückgeben').then(() => true,
    e => (console.warn(`Ränge zurückgeben: ${e.message}`), false));
}

// Für /setup: allen auf dem Server fehlende gemerkte Ränge zurückgeben. Liefert die Zahl der Personen.
export async function restoreAll(guild) {
  const members = await guild.members?.fetch().catch(e => console.warn(`Mitglieder laden: ${e.message}`));
  let count = 0;
  for (const member of members?.values() ?? []) if (await restore(member)) count++;
  return count;
}

export function forget(userId) {
  delete data.savedRanks[userId];
  save();
}
