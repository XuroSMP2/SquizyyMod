package de.squizyy;

import com.google.gson.*;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;

/** Discord-Links, Live-Status und Marktpreise vom Discord-Bot. Kostet keine Netlify-Credits. */
public final class Community {
    // Hier steht nur die Adresse des Bots, sie lässt sich auf GitHub ohne neue Version ändern.
    private static final String CONFIG = "https://raw.githubusercontent.com/XuroSMP2/SquizyyMod/main/discord.json";
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
    static volatile JsonObject data = new JsonObject();
    static volatile String status = "Lade...";
    static volatile int version;
    static volatile String bot = "";
    private static long next;

    static void refresh() {
        if (System.currentTimeMillis() < next) return;
        next = System.currentTimeMillis() + 60_000;
        get(CONFIG).thenCompose(config -> {
            String bot = config.has("bot") ? config.get("bot").getAsString().replaceAll("/+$", "") : "";
            if (!bot.startsWith("https://")) throw new IllegalStateException("leer");
            Community.bot = bot;
            return get(bot + "/api/public");
        }).thenAccept(o -> {
            data = o;
            status = "";
            version++;
        }).exceptionally(e -> {
            status = e.getCause() instanceof IllegalStateException ? "Der Discord-Bot ist noch nicht eingerichtet." : "Discord-Bot nicht erreichbar.";
            version++;
            return null;
        });
    }

    private static java.util.concurrent.CompletableFuture<JsonObject> get(String url) {
        HttpRequest request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(8)).build();
        return HTTP.sendAsync(request, HttpResponse.BodyHandlers.ofString())
            .thenApply(r -> JsonParser.parseString(r.body()).getAsJsonObject());
    }

    /** Text ohne Farbcodes, damit von außen nichts eingefärbt oder versteckt wird. */
    private static String text(JsonObject o, String key) {
        JsonElement e = o.get(key);
        return e == null || !e.isJsonPrimitive() ? "" : e.getAsString().replace("§", "");
    }

    /** Nur https-Links werden angeboten. */
    static String link(String key) {
        String url = text(data, key);
        return url.startsWith("https://") ? url : "";
    }

    static List<String> prices() {
        List<String> out = new ArrayList<>();
        if (data.has("prices")) for (JsonElement e : data.getAsJsonArray("prices")) {
            JsonObject p = e.getAsJsonObject();
            out.add(text(p, "item") + ": §6" + text(p, "price"));
        }
        return out;
    }

    static List<String> live() {
        List<String> out = new ArrayList<>();
        if (data.has("live")) for (JsonElement e : data.getAsJsonArray("live")) {
            JsonObject s = e.getAsJsonObject();
            out.add("§c● LIVE §f" + text(s, "name") + " §7" + text(s, "title"));
        }
        return out;
    }
}
