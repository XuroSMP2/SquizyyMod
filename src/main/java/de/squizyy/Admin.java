package de.squizyy;

import com.google.gson.*;
import java.net.URI;
import java.net.http.*;
import java.text.SimpleDateFormat;
import java.time.Duration;
import java.util.*;
import java.util.function.Consumer;
import net.minecraft.client.Minecraft;

/**
 * Admin-Reiter. Ränge und Chat laufen über die Team-Seite bei Netlify (Passwort), Market+ über den Bot
 * (Login-Code der Mod, Name in ADMIN_NAMES). Ob jemand etwas darf, entscheidet immer der Server.
 */
public final class Admin {
    // Fest eingetragen, damit das Passwort nie an eine umgestellte Adresse geht.
    private static final String TEAM = "https://squizyyplusmod.netlify.app/trusted";
    static final String[] RANKS = {"trusted", "vip", "mod", "admin", "owner", "media"};
    static int mode; // 0 Ränge, 1 Chat, 2 Market+
    static String draftName = "", draftNumber = "", draftWord = "";
    static int rank;
    static volatile String status = "";
    /** Steigt, wenn sich An- oder Abmeldung ändert; dann baut das Menü die Knöpfe neu. */
    static volatile int version;

    // Passwort und Cookie bleiben nur im Arbeitsspeicher.
    private static String key = "", cookie = "";
    private static volatile JsonObject team;
    private static volatile JsonArray plus;

    static boolean loggedIn() { return mode == 2 ? plus != null : team != null; }

    static void logout() {
        key = cookie = "";
        team = null;
        plus = null;
        status = "Abgemeldet.";
        version++;
    }

    /** Liest das Passwort aus der Zwischenablage, damit es nie auf dem Bildschirm steht. */
    static void login() {
        if (mode == 2) { loadPlus(); return; }
        String pasted = Minecraft.getInstance().keyboardHandler.getClipboard().trim();
        if (pasted.isEmpty() || pasted.length() > 100) { status = "§cKopiere zuerst das Team-Passwort."; return; }
        key = pasted;
        reload();
    }

    static void reload() {
        if (mode == 2) loadPlus(); else team(body("overview"), true);
    }

    static void giveRank() { team(body("add", "name", draftName.trim(), "rank", RANKS[rank]), false); }
    static void removeRank() { team(body("remove", "name", draftName.trim()), false); }
    static void mute() { team(body("mute", "name", draftName.trim(), "minutes", draftNumber.trim()), false); }
    static void unmute() { team(body("unmute", "name", draftName.trim()), false); }
    static void addWord() { team(body("addword", "name", draftWord.trim()), false); }
    static void removeWord() { team(body("delword", "name", draftWord.trim()), false); }

    private static JsonObject body(String action, String... pairs) {
        JsonObject o = new JsonObject();
        o.addProperty("action", action);
        for (int i = 0; i + 1 < pairs.length; i += 2) o.addProperty(pairs[i], pairs[i + 1]);
        return o;
    }

    private static void team(JsonObject body, boolean overview) {
        if (key.isEmpty()) return;
        body.addProperty("key", key);
        status = "Lade...";
        send(HttpRequest.newBuilder(URI.create(TEAM)).POST(HttpRequest.BodyPublishers.ofString(body.toString())), r -> {
            JsonObject answer = json(r);
            if (r.statusCode() != 200) {
                if (r.statusCode() == 401) { key = ""; team = null; version++; }
                status = "§c" + (answer.has("error") ? clean(answer, "error") : "Fehler " + r.statusCode() + ", kurz warten.");
                return;
            }
            if (overview) {
                boolean first = team == null;
                team = answer;
                if (status.equals("Lade...")) status = "Angemeldet als " + (clean(answer, "role").equals("admin") ? "Admin" : "Mod");
                if (first) version++;
            } else {
                String message = answer.has("msg") ? clean(answer, "msg") : "Gespeichert.";
                team(body("overview"), true);
                status = "§a" + message;
            }
        });
    }

    private static void loadPlus() { plus(null); }

    static void grantPlus() { plus(body("grant", "name", draftName.trim(), "months", draftNumber.isBlank() ? "1" : draftNumber.trim())); }
    static void revokePlus() { plus(body("revoke", "name", draftName.trim())); }

    private static void plus(JsonObject change) {
        String bot = Community.bot;
        if (bot.isEmpty()) { Community.refresh(); status = "§cBot noch nicht erreichbar, gleich nochmal."; return; }
        if (cookie.isEmpty()) {
            if (Net.code.isEmpty()) { Net.loadCode(false); status = "§cLogin-Code wird geladen, gleich nochmal."; return; }
            JsonObject login = new JsonObject();
            login.addProperty("name", Minecraft.getInstance().getUser().getName());
            login.addProperty("code", Net.code);
            status = "Lade...";
            send(HttpRequest.newBuilder(URI.create(bot + "/api/login")).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(login.toString())), r -> {
                if (r.statusCode() != 200) { status = "§cAnmeldung fehlgeschlagen (" + r.statusCode() + ")."; return; }
                cookie = r.headers().firstValue("set-cookie").map(c -> c.split(";")[0]).orElse("");
                if (!cookie.isEmpty()) plus(change);
            });
            return;
        }
        var request = HttpRequest.newBuilder(URI.create(bot + "/api/admin")).header("Cookie", cookie);
        if (change != null) request.header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(change.toString()));
        status = "Lade...";
        send(request, r -> {
            JsonObject answer = json(r);
            if (r.statusCode() != 200) {
                status = "§c" + (r.statusCode() == 403 ? "Dein Name steht nicht in ADMIN_NAMES bei Railway." : clean(answer, "error"));
                return;
            }
            boolean first = plus == null;
            plus = answer.getAsJsonArray("list");
            status = change == null ? "Laufende Abos: " + plus.size() : "§aGespeichert.";
            if (first) version++;
        });
    }

    private static void send(HttpRequest.Builder request, Consumer<HttpResponse<String>> done) {
        Data.HTTP.sendAsync(request.timeout(Duration.ofSeconds(15)).build(), HttpResponse.BodyHandlers.ofString())
            .whenComplete((r, error) -> Minecraft.getInstance().execute(() -> {
                if (error != null) { status = "§cServer nicht erreichbar."; return; }
                try { done.accept(r); } catch (Exception e) { status = "§cUnerwartete Antwort."; }
            }));
    }

    private static JsonObject json(HttpResponse<String> r) {
        try { return JsonParser.parseString(r.body()).getAsJsonObject(); } catch (Exception e) { return new JsonObject(); }
    }

    // Texte von anderen Spielern ohne Farbcodes anzeigen.
    private static String clean(JsonObject o, String field) {
        JsonElement e = o.get(field);
        return e == null || !e.isJsonPrimitive() ? "" : e.getAsString().replace("§", "");
    }

    private static String time(long millis) { return new SimpleDateFormat("dd.MM. HH:mm").format(new Date(millis)); }

    static List<String> lines() {
        List<String> out = new ArrayList<>();
        if (mode == 2) {
            if (plus != null) for (JsonElement e : plus) {
                JsonObject p = e.getAsJsonObject();
                out.add(clean(p, "name") + " §7bis " + time(p.get("until").getAsLong()));
            }
            return out;
        }
        JsonObject data = team;
        if (data == null) return out;
        if (mode == 0) {
            for (var e : data.getAsJsonObject("ranks").entrySet())
                out.add(e.getKey().replace("§", "") + " §6" + e.getValue().getAsString().replace("§", "").toUpperCase(Locale.ROOT));
            return out;
        }
        for (JsonElement e : data.getAsJsonArray("mutes")) {
            JsonObject m = e.getAsJsonObject();
            out.add("§cStumm: §f" + clean(m, "name") + " §7bis " + time(m.get("until").getAsLong()));
        }
        var words = data.getAsJsonArray("words");
        if (words.size() > 0) {
            StringJoiner list = new StringJoiner(", ");
            words.forEach(w -> list.add(w.getAsString().replace("§", "")));
            out.add("§eGesperrt: §f" + list);
        }
        for (JsonElement e : data.getAsJsonArray("log")) {
            JsonObject m = e.getAsJsonObject();
            out.add("§8" + time(m.get("at").getAsLong()) + " §f" + clean(m, "from") + ": " + (m.has("blocked") ? "§c" : "§7") + clean(m, "text"));
        }
        return out;
    }
}
