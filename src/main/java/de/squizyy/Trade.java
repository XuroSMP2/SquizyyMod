package de.squizyy;

import java.time.LocalDate;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import net.fabricmc.fabric.api.client.message.v1.ClientReceiveMessageEvents;
import net.fabricmc.fabric.api.client.message.v1.ClientSendMessageEvents;
import net.minecraft.client.Minecraft;
import net.minecraft.core.registries.BuiltInRegistries;

/** Verkaufsschutz beim Einstellen ins Auktionshaus und Verdienst-Zähler. */
public final class Trade {
    /** Warnung, wenn der Preis unter diesem Anteil des Marktwerts liegt. */
    static final double LIMIT = 0.7;
    static final Pattern SELL = Pattern.compile("(?i)^(?:ah|auction|auctionhouse|auktion) (?:sell|verkaufen) (\\S+).*$");
    // Wie bei Zahlungen zählen nur Zeilen, die so BEGINNEN, damit Spielerchat nicht mitzählt.
    private static final String START = "^(?:\\[[\\w. ]*\\]|[^\\w\\[])*";
    static final Pattern[] SOLD = {
        Pattern.compile(START + "Du hast .{1,60}? für \\$? ?(?<betrag>[\\d.,]+[kKmMbB]?) ?\\$? verkauft"),
        Pattern.compile(START + "\\.?\\w{3,16} hat dein.{0,60}? für \\$? ?(?<betrag>[\\d.,]+[kKmMbB]?) ?\\$? gekauft")
    };

    private static long session;
    private static final long started = System.currentTimeMillis();
    private static String warned = "";
    private static long warnedAt;

    static void init() {
        ClientReceiveMessageEvents.GAME.register((message, overlay) -> {
            if (!overlay) onMessage(message.getString().replaceAll("§.", ""));
        });
        ClientSendMessageEvents.ALLOW_COMMAND.register(Trade::allow);
    }

    private static void onMessage(String text) {
        if (text.startsWith("*")) return;
        String own = Options.get("pay", "");
        Matcher pay = Pattern.compile(own.isEmpty() ? Events.PAY[0] : own).matcher(text);
        // Während einer Auktion sind Zahlungen Gebote; gezählt wird dann nur der Zuschlag.
        if (pay.find()) {
            if (!Events.auction) add(Events.parse(pay.group("betrag")));
            return;
        }
        for (Pattern p : SOLD) {
            Matcher m = p.matcher(text);
            if (m.find()) { add(Events.parse(m.group("betrag"))); return; }
        }
    }

    static void add(long amount) {
        if (amount <= 0) return;
        session += amount;
        long sum = today() + amount;
        Options.set("earnDay", LocalDate.now().toString());
        Options.set("earnSum", String.valueOf(sum));
    }

    static long today() {
        if (!Options.get("earnDay", "").equals(LocalDate.now().toString())) return 0;
        try { return Long.parseLong(Options.get("earnSum", "0")); } catch (NumberFormatException e) { return 0; }
    }

    static String line() {
        // Mindestens 10 Minuten rechnen, sonst ist der Stundenwert am Anfang riesig.
        double hours = Math.max(10 * 60_000, System.currentTimeMillis() - started) / 3_600_000.0;
        return "§7Verdienst heute §a" + Value.shortMoney(today()) + " §7| pro Std §f" + Value.shortMoney(Math.round(session / hours));
    }

    /** Hält den Befehl einmal an; dieselbe Eingabe direkt danach geht durch. */
    private static boolean allow(String command) {
        var player = Minecraft.getInstance().player;
        if (!Options.on("sellguard") || player == null) return true;
        Matcher m = SELL.matcher(command.trim());
        if (!m.matches()) return true;
        long price = Events.parse(m.group(1));
        var held = player.getMainHandItem();
        if (price <= 0 || held.isEmpty()) return true;
        String id = BuiltInRegistries.ITEM.getKey(held.getItem()).getPath().toLowerCase(Locale.ROOT);
        Double market = Data.market.get(id);
        if (market == null || market <= 0) {
            double[] average = Data.average(id);
            market = average == null ? null : average[0];
        }
        if (market == null) return true;
        double worth = market * held.getCount();
        if (price >= worth * LIMIT) return true;
        String key = command + "|" + id + "|" + held.getCount();
        if (key.equals(warned) && System.currentTimeMillis() - warnedAt < 15_000) {
            warned = "";
            return true;
        }
        warned = key;
        warnedAt = System.currentTimeMillis();
        Net.say("§c§lVerkaufsschutz: §f" + held.getCount() + "x " + held.getHoverName().getString() + " ist etwa §6" + Data.money(worth)
            + " §fwert, du verlangst §c" + Data.money(price) + "§f. Wenn das stimmt, gib den Befehl noch einmal ein.");
        return false;
    }
}
