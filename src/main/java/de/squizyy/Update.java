package de.squizyy;

import com.google.gson.*;
import java.net.URI;
import java.net.http.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import net.fabricmc.loader.api.FabricLoader;

/** Auto-Update über GitHub-Releases und die stündliche Secret-Meta. */
public final class Update {
    private static final String RELEASE = "https://github.com/XuroSMP2/SquizyyMod/releases/latest/download/";
    private static final String META = "https://squizyyplusmod.netlify.app/meta";
    private static final HttpClient HTTP = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NORMAL).build();
    static volatile String status = "Noch nicht geprüft";
    static volatile List<String> meta = List.of("Lade Meta...");
    private static volatile byte[] pending;
    // Der Changelog liegt als Textdatei im Projekt und lässt sich ohne neue Version ändern.
    private static final String CHANGELOG = "https://raw.githubusercontent.com/XuroSMP2/SquizyyMod/main/CHANGELOG.md";
    static volatile List<String> changelog = List.of("§7Lade Changelog...");
    private static long nextLog;
    private static long nextMeta, nextCheck;
    private static Path jar;

    static void init() {
        var mod = FabricLoader.getInstance().getModContainer("squizyymod").orElseThrow();
        try {
            Path p = mod.getOrigin().getPaths().get(0);
            if (p.toString().endsWith(".jar")) jar = p;
        } catch (Exception ignored) { }
        // Erst beim Beenden ersetzen, weil die Datei während des Spiels benutzt wird.
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            if (pending == null || jar == null) return;
            try (var out = Files.newOutputStream(jar)) { out.write(pending); } catch (Exception ignored) { }
        }));
    }

    /** Beim Öffnen des Updates-Reiters, höchstens alle 5 Minuten. */
    static void loadChangelog() {
        if (System.currentTimeMillis() < nextLog) return;
        nextLog = System.currentTimeMillis() + 300_000;
        get(CHANGELOG, HttpResponse.BodyHandlers.ofString()).thenAccept(text -> {
            List<String> out = new ArrayList<>();
            for (String line : text.replace("§", "").split("\\R")) {
                if (line.startsWith("## ")) {
                    if (!out.isEmpty()) out.add("");
                    out.add("§6§l" + line.substring(3).trim());
                } else if (line.startsWith("- ")) out.add("• " + line.substring(2).trim());
                else if (!line.isBlank()) out.add("§7" + line.trim());
            }
            changelog = out;
        }).exceptionally(t -> {
            nextLog = System.currentTimeMillis() + 15_000;
            changelog = List.of("§cChangelog gerade nicht erreichbar.");
            return null;
        });
    }

    static boolean ready() { return pending != null; }

    static String version() {
        return FabricLoader.getInstance().getModContainer("squizyymod").orElseThrow().getMetadata().getVersion().getFriendlyString();
    }

    private static <T> java.util.concurrent.CompletableFuture<T> get(String url, HttpResponse.BodyHandler<T> handler) {
        return HTTP.sendAsync(HttpRequest.newBuilder(URI.create(url)).build(), handler).thenApply(r -> {
            if (r.statusCode() != 200) throw new RuntimeException("HTTP " + r.statusCode());
            return r.body();
        });
    }

    /** Wird jede Minute aufgerufen, fragt aber nur stündlich. */
    static void refresh() {
        long now = System.currentTimeMillis();
        if (now >= nextMeta) {
            nextMeta = now + 3_600_000;
            get(META, HttpResponse.BodyHandlers.ofString()).thenAccept(Update::readMeta)
                .exceptionally(t -> { nextMeta = System.currentTimeMillis() + 300_000; return null; });
        }
        if (now >= nextCheck && Options.on("autoupdate")) {
            nextCheck = now + 3_600_000;
            check();
        }
    }

    static void check() {
        if (jar == null || pending != null) return;
        status = "Prüfe...";
        get(RELEASE + "version.txt", HttpResponse.BodyHandlers.ofString()).thenAccept(text -> {
            String latest = text.trim();
            if (build(latest) <= build(version())) { status = "§aAktuell (" + version() + ")"; return; }
            status = "§eLade " + latest + "...";
            String hash = get(RELEASE + "sha256.txt", HttpResponse.BodyHandlers.ofString()).join().trim();
            byte[] data = get(RELEASE + "SquizyyMod.jar", HttpResponse.BodyHandlers.ofByteArray()).join();
            try {
                if (!HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data)).equals(hash)) {
                    status = "§cDownload beschädigt";
                    return;
                }
            } catch (java.security.NoSuchAlgorithmException e) { return; }
            pending = data;
            status = "§a" + latest + " geladen. Minecraft neu starten!";
            Net.say("§d[SquizyyMod] Update " + latest + " wird beim Beenden installiert.");
        }).exceptionally(t -> { status = "§cUpdate-Prüfung fehlgeschlagen"; return null; });
    }

    private static int build(String version) {
        try { return Integer.parseInt(version.substring(version.lastIndexOf('.') + 1)); }
        catch (NumberFormatException e) { return 0; }
    }

    private static void readMeta(String body) {
        JsonObject o = JsonParser.parseString(body).getAsJsonObject();
        List<String> out = new ArrayList<>();
        out.add("§6AUFTRÄGE WEIT ÜBER MARKTPREIS");
        for (JsonElement e : o.getAsJsonArray("orders")) {
            var x = e.getAsJsonObject();
            out.add(x.get("item").getAsString() + " §a$" + x.get("price").getAsString() + " §7(Markt $"
                + x.get("market").getAsString() + ", offen " + x.get("open").getAsString() + ")");
        }
        out.add("§6FLIPS: IM AH KAUFEN, AN AUFTRAG LIEFERN");
        for (JsonElement e : o.getAsJsonArray("flips")) {
            var x = e.getAsJsonObject();
            out.add(x.get("item").getAsString() + " von " + x.get("seller").getAsString() + " §a+$" + x.get("profit").getAsString());
        }
        meta = out;
    }
}
