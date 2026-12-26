// Ingame-Name als Nickname: beim Freischalten und bei der Clan-Bewerbung.
import { ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } from 'discord.js';

// Java-Namen, dazu Bedrock-Spieler mit Punkt davor.
export const ingame = text => {
  const name = String(text ?? '').trim();
  return /^\.?\w{3,16}$/.test(name) ? name : null;
};

export const joinForm = () => new ModalBuilder().setCustomId('join').setTitle('Willkommen!')
  .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('name').setLabel('Dein Ingame-Name')
    .setMinLength(3).setMaxLength(17).setRequired(true).setStyle(TextInputStyle.Short)));

// false, wenn Discord es nicht erlaubt (Server-Inhaber, höhere Rolle oder fehlendes Recht).
export const setIngameNick = (member, name) => member.setNickname(name, 'Ingame-Name')
  .then(() => true, e => (console.warn(`Nickname ${name}: ${e.message}`), false));
