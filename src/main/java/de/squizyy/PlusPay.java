package de.squizyy;

import com.google.gson.*;
import java.net.URI;
import java.net.http.*;
import java.nio.file.*;
import java.time.Duration;
import java.util.*;
import java.util.regex.Pattern;
import net.fabricmc.fabric.api.client.message.v1.ClientReceiveMessageEvents;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;

/**
 * Market+ automatisch freischalten. Läuft nur beim Zahlungsempfänger: Kommt genug Geld an,
 * meldet die Mod den Zahler an den Bot. Offene Meldungen bleiben gespeichert, bis der Bot sie hat.
 */
public final class PlusPay {
    private static final Path FILE = FabricLoader.getInstance().getConfigDir().resolve("squizyymod_plus.json");
    private static JsonArray open = new JsonArray();
    private static boolean busy;

    static void init() {
        try { open = JsonParser.parseString(Files.readString(FILE)).getAsJsonArray(); } catch (Exception ignored) { }
        ClientReceiveMessageEvents.GAME.register((message, overlay) -> {
            if (!overlay) onMessage(message.getString().replaceAll("§.", ""));
        });
    }

    private static boolean receiver() {
        var plus = Community.data.getAsJsonObject("plus");
        return plus != null && plus.get("payTo").getAsString().equalsIgnoreCase(Minecraft.getInstance().getUser().getName());
    }

    private static void onMessage(String text) {
        // Während einer Auktion ist jede Zahlung ein Gebot. "*"-Zeilen kann jeder Spieler selbst schreiben.
        if (Events.auction || text.startsWith("*") || !receiver()) return;
        var m = Pattern.compile(Events.PAY[0]).matcher(text);
        if (!m.find()) return;
        long amount = Events.parse(m.group("betrag"));
        double price = Community.data.getAsJsonObject("plus").get("price").getAsDouble();
        if (amount < price) return;
        JsonObject pay = new JsonObject();
        pay.addProperty("id", UUID.randomUUID().toString());
        pay.addProperty("payer", m.group("name"));
        pay.addProperty("amount", amount);
        open.add(pay);
        save();
    }

    /** Alle paar Sekunden: die älteste offene Zahlung an den Bot schicken. */
    static void tick() {
        if (busy || open.isEmpty() || Community.bot.isEmpty()) return;
        if (Net.code.isEmpty()) { Net.loadCode(false); return; }
        JsonObject pay = open.get(0).getAsJsonObject(), body = pay.deepCopy();
        body.addProperty("name", Minecraft.getInstance().getUser().getName());
        body.addProperty("code", Net.code);
        var request = HttpRequest.newBuilder(URI.create(Community.bot + "/api/plus/pay")).timeout(Duration.ofSeconds(15))
            .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body.toString())).build();
        busy = true;
        Data.HTTP.sendAsync(request, HttpResponse.BodyHandlers.ofString()).whenComplete((r, error) -> Minecraft.getInstance().execute(() -> {
            busy = false;
            if (error != null) return;
            int status = r.statusCode();
            // Alter Code: neu holen und später noch einmal.
            if (status == 401) { Net.code = ""; return; }
            if (status == 200) Net.say("§a[Market+] " + pay.get("payer").getAsString() + " ist freigeschaltet.");
            else if (status == 400 || status == 403) Net.say("§c[Market+] " + pay.get("payer").getAsString() + " konnte nicht freigeschaltet werden. Bitte im Admin-Panel eintragen.");
            else return;
            open.remove(0);
            save();
        }));
    }

    private static void save() {
        try { Files.writeString(FILE, open.toString()); } catch (Exception ignored) { }
    }
}
