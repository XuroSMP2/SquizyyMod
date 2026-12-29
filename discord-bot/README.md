# Clan-Discord-Bot

## 1. Bot anlegen
1. https://discord.com/developers/applications → **New Application**.
2. Unter **Bot**: **Reset Token** und kopieren. Niemals auf GitHub hochladen.
3. Dort **Server Members Intent** und **Message Content Intent** einschalten (Willkommen, Logs, Ticket-Protokolle).
4. Unter **OAuth2 → URL Generator**: `bot` und `applications.commands` wählen, als Bot-Recht **Administrator**, Link öffnen und den Bot einladen.
   (Wer weniger Rechte geben will: Kanäle verwalten, Rollen verwalten, Nicknames verwalten, Nachrichten senden, Links einbetten, Verlauf lesen, Verbinden, Emojis verwalten, Mitglieder verschieben, Threads erstellen.)

## 2. Railway
1. **New Project → Deploy from GitHub repo** → `XuroSMP2/SquizyyMod`.
2. Im Service unter **Settings → Root Directory**: `discord-bot`.
3. Ein **Volume** anhängen (Mount Path `/data`), sonst sind Preise und Giveaways nach jedem Neustart weg.
4. Unter **Variables** eintragen (siehe unten).
5. Unter **Settings → Networking → Generate Domain** eine öffentliche Adresse erzeugen.

| Variable | Pflicht | Inhalt |
|---|---|---|
| `DISCORD_TOKEN` | ja | Bot-Token |
| `GUILD_ID` | ja | Server-ID (Discord-Entwicklermodus an, Rechtsklick auf den Server) |
| `CLAN_NAME` | | Standard `MRKET` |
| `IMPRINT_NAME`, `IMPRINT_ADDRESS`, `IMPRINT_EMAIL` | | Angaben für das Impressum der Website |
| `DISCORD_INVITE` | | Standard: `https://discord.gg/EewHrmQJQ9` |
| `TWITCH_CHANNELS` | | Namen mit Komma, der erste erscheint in der Mod |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | für Live-Meldungen | https://dev.twitch.tv/console/apps |
| `TIKTOK_URL`, `YOUTUBE_URL` | | ganze Links mit `https://` |
| `SPAWNER_BANNER` | | Bildlink (`https://`) unter der Spawner-Tafel |

## 3. Mod verbinden
In der Datei `discord.json` (Hauptordner des Repos) die Railway-Adresse eintragen:

```json
{ "bot": "https://dein-bot.up.railway.app" }
```

## Preisvorschläge
Ändert sich der Marktwert der Drops um mindestens 5 %, postet der Bot im Kanal `preis-vorschläge` neue Preise. Erst der Knopf „Vorschlag übernehmen“ ändert die Tafel.

## Website
Die Adresse aus Schritt 2.5 zeigt auch die Website **Nexo Market** (Spawner, Auktionen, Aufträge, Flips, Itempreise, Clans, Rangliste).

## 4. Befehle
`/setup` überarbeitet den Server: vorhandene Kanäle bekommen das aktuelle Design, fehlende werden ergänzt. Gelöscht wird nichts.

`/setup`, `/vouch`, `/bewertungen`, `/rang geben`, `/rang entfernen`, `/spawner setzen`, `/spawner entfernen`, `/spawner vorschlag`, `/preis setzen`, `/preis entfernen`, `/preise`, `/giveaway`, `/ankuendigung`, `/changelog`, `/tiktok`

## Market+, Spawner-Gewinn, Portfolio und Preisalarm

- Discord: `/market info|trends|spawner|alarm|alarme|alarm-weg|besitz|portfolio`
- Website: Seiten „Market+“, „Portfolio“ und „Preisalarm“ (Portfolio und Alarme nach Anmeldung mit der Mod; mit `/verify` gilt derselbe Stand in Discord)
- Mod: `/alarm <item> <preis>`, `/alarm liste`, `/alarm weg <item>`, `/spawnerinfo <name> <anzahl>` und Preise im Spawner-Tooltip
- Der Spawner-Gewinn ist eine Schätzung: Drops zum Marktpreis mal 500 Mobs pro Stunde. Anderer Wert über die Variable `SPAWNER_RATE`.

### Market+ Abo

1m Spielgeld pro 30 Tage. Frei bleiben Spawner-Gewinn, Item-Info, Portfolio und 5 Preisalarme. Mit Market+: Trends, Schnäppchen, 20 Preisalarme.

Freischalten: Website-Seite „Admin“ (nur sichtbar für Admins) oder im Discord `/plus geben|weg|liste`.

Variablen bei Railway: `ADMIN_NAMES` (Minecraft-Namen der Admins, Komma), `PLUS_PAY_TO` (an wen gezahlt wird), `PLUS_PRICE` (Anzeige, Standard `1m`).

**Automatisch:** Hat der Empfänger (`PLUS_PAY_TO`) die Mod und ist online, schaltet seine Mod bei einer Zahlung ab 1m den Zahler frei (1 Monat je 1m, nicht während einer laufenden Auktion). Zahlungen, während er offline ist, trägt ein Admin selbst ein.
