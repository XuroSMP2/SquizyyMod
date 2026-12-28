package de.squizyy;

import com.google.gson.*;
import com.mojang.brigadier.arguments.StringArgumentType;
import java.nio.file.*;
import java.util.*;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandManager;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandRegistrationCallback;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.sounds.SoundEvents;

/** Preisalarme im Spiel: /alarm <item> <preis>. Jeder Alarm meldet sich einmal und wird dann gelöscht. */
public final class Alarms {
    private static final Path FILE = FabricLoader.getInstance().getConfigDir().resolve("squizyymod_alarme.json");
    /** Item -> {Zielpreis, 1 = auslösen wenn darunter} */
    private static final Map<String, double[]> alarms = new TreeMap<>();
    private static final int MAX = 30;

    static void init() {
        try {
            JsonParser.parseString(Files.readString(FILE)).getAsJsonObject().entrySet().forEach(e -> {
                var a = e.getValue().getAsJsonArray();
                alarms.put(e.getKey(), new double[]{a.get(0).getAsDouble(), a.get(1).getAsDouble()});
            });
        } catch (Exception ignored) { }
        ClientCommandRegistrationCallback.EVENT.register((d, access) -> {
            d.register(ClientCommandManager.literal("alarm")
                .executes(c -> { list(); return 1; })
                .then(ClientCommandManager.argument("text", StringArgumentType.greedyString())
                    .executes(c -> { command(StringArgumentType.getString(c, "text")); return 1; })));
            d.register(ClientCommandManager.literal("spawnerinfo")
                .executes(c -> { spawner(""); return 1; })
                .then(ClientCommandManager.argument("text", StringArgumentType.greedyString())
                    .executes(c -> { spawner(StringArgumentType.getString(c, "text")); return 1; })));
        });
    }

    /** "250k", "2,5m" oder "1000" -> Zahl, sonst -1. */
    static double parse(String text) {
        var m = java.util.regex.Pattern.compile("(\\d+(?:[.,]\\d+)?)([kmb]?)").matcher(text.toLowerCase(Locale.ROOT));
        if (!m.matches()) return -1;
        double factor = switch (m.group(2)) { case "k" -> 1e3; case "m" -> 1e6; case "b" -> 1e9; default -> 1; };
        return Double.parseDouble(m.group(1).replace(',', '.')) * factor;
    }

    private static String key(String item) {
        String lower = item.trim().toLowerCase(Locale.ROOT).replace("minecraft:", "");
        if (lower.endsWith("spawner") && lower.length() > 7) {
            var s = Spawners.find(lower.replace("spawner", " ").replace('-', ' ').trim());
            if (s == null) s = Spawners.find(lower);
            return s == null ? null : "spawner:" + s.get("id").getAsString();
        }
        String id = lower.replace(' ', '_');
        return Data.market.containsKey(id) ? id : null;
    }

    private static double value(String key) {
        if (key.startsWith("spawner:")) {
            for (var s : Spawners.all()) if (key.substring(8).equals(s.get("id").getAsString()))
                return s.get("sellValue").isJsonNull() ? -1 : s.get("sellValue").getAsDouble();
            return -1;
        }
        return Data.market.getOrDefault(key, -1.0);
    }

    private static String label(String key) { return key.startsWith("spawner:") ? key.substring(8) + "-Spawner" : key; }

    private static void command(String text) {
        String[] words = text.trim().split("\\s+");
        if (words[0].equalsIgnoreCase("liste")) { list(); return; }
        if (words[0].equalsIgnoreCase("weg") && words.length > 1) {
            String item = String.join(" ", Arrays.copyOfRange(words, 1, words.length));
            String key = key(item);
            boolean removed = alarms.remove(key == null ? item : key) != null;
            if (removed) save();
            Net.say(removed ? "Alarm gelöscht." : "Dafür gibt es keinen Alarm.");
            return;
        }
        double target = words.length < 2 ? -1 : parse(words[words.length - 1]);
        if (target <= 0) { Net.say("So geht's: /alarm netherite ingot 1k  ·  /alarm liste  ·  /alarm weg <item>"); return; }
        String key = key(String.join(" ", Arrays.copyOfRange(words, 0, words.length - 1)));
        if (key == null) { Net.say("Dieses Item kenne ich nicht."); return; }
        double now = value(key);
        if (now < 0) { Net.say("Dafür gibt es gerade keinen Preis."); return; }
        if (!alarms.containsKey(key) && alarms.size() >= MAX) { Net.say("Höchstens " + MAX + " Alarme."); return; }
        alarms.put(key, new double[]{target, target <= now ? 1 : 0});
        save();
        Net.say("§aAlarm für " + label(key) + (target <= now ? " bei höchstens " : " bei mindestens ") + Value.shortMoney(target)
            + " §7(jetzt " + Value.shortMoney(now) + ")");
    }

    private static void list() {
        if (alarms.isEmpty()) { Net.say("Keine Alarme. Beispiel: /alarm netherite ingot 1k"); return; }
        alarms.forEach((key, a) -> Net.say("§e" + label(key) + " §7" + (a[1] > 0 ? "≤ " : "≥ ") + Value.shortMoney(a[0])
            + " · jetzt " + (value(key) < 0 ? "?" : Value.shortMoney(value(key)))));
    }

    private static void spawner(String text) {
        if (Spawners.all().isEmpty()) { Net.say("Die Spawner-Preise laden noch."); return; }
        String[] words = text.trim().split("\\s+");
        int count = 1;
        String name = text.trim();
        if (words.length > 1 && words[words.length - 1].matches("\\d{1,6}")) {
            count = Math.max(1, Integer.parseInt(words[words.length - 1]));
            name = String.join(" ", Arrays.copyOfRange(words, 0, words.length - 1));
        }
        var found = name.isEmpty() ? null : Spawners.find(name);
        if (found != null) { Spawners.lines(found, count).forEach(Net::say); return; }
        for (var s : Spawners.all()) Net.say("§d" + s.get("name").getAsString() + "§7: wir zahlen §a" + s.get("buy").getAsString()
            + (s.get("perHour").isJsonNull() ? "" : " §7· Gewinn §b" + Value.shortMoney(s.get("perHour").getAsDouble()) + "/Std"));
    }

    static void check() {
        if (alarms.isEmpty()) return;
        boolean changed = false;
        for (var it = alarms.entrySet().iterator(); it.hasNext(); ) {
            var e = it.next();
            double now = value(e.getKey()), target = e.getValue()[0];
            if (now < 0 || (e.getValue()[1] > 0 ? now > target : now < target)) continue;
            Net.say("§6§lPreisalarm: §f" + label(e.getKey()) + " steht bei §a" + Value.shortMoney(now));
            Minecraft.getInstance().player.playSound(SoundEvents.EXPERIENCE_ORB_PICKUP, 1f, 1f);
            it.remove();
            changed = true;
        }
        if (changed) save();
    }

    private static void save() {
        try { Files.writeString(FILE, new Gson().toJson(alarms)); } catch (Exception ignored) { }
    }
}
