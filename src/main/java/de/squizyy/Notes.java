package de.squizyy;

import java.nio.file.*;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.resources.sounds.SimpleSoundInstance;
import net.minecraft.sounds.SoundEvents;

/** Handels-Notizen (wer schuldet wem was) und Spawner-Timer. Bleibt alles auf diesem Rechner. */
public final class Notes {
    private static final Path FILE = FabricLoader.getInstance().getConfigDir().resolve("squizyymod_notizen.txt");
    private static final int[] MINUTES = {0, 15, 30, 60, 120, 240, 480};
    private static final List<String> notes = new ArrayList<>();
    private static boolean rang;

    static void init() {
        try { notes.addAll(Files.readAllLines(FILE)); } catch (Exception ignored) { }
    }

    static List<String> list() { return notes; }

    static void add(String name, String text) {
        if (name.isBlank() && text.isBlank()) return;
        String date = LocalDate.now().format(DateTimeFormatter.ofPattern("dd.MM."));
        notes.add(0, date + " " + (name.isBlank() ? "" : name.trim() + ": ") + text.trim());
        save();
    }

    static void remove(int index) {
        if (index < 0 || index >= notes.size()) return;
        notes.remove(index);
        save();
    }

    private static void save() {
        try { Files.write(FILE, notes); } catch (Exception ignored) { }
    }

    static int minutes() {
        try { return Integer.parseInt(Options.get("timerMinutes", "0")); } catch (NumberFormatException e) { return 0; }
    }

    /** Nächste Dauer wählen und neu starten. */
    static void nextMinutes() {
        int i = 0;
        while (i < MINUTES.length && MINUTES[i] != minutes()) i++;
        Options.set("timerMinutes", String.valueOf(MINUTES[(i + 1) % MINUTES.length]));
        restart();
    }

    static void restart() {
        Options.set("timerStart", String.valueOf(System.currentTimeMillis()));
        rang = false;
    }

    /** Restzeit in Millisekunden; 0 = fällig. */
    private static long left() {
        long start;
        try { start = Long.parseLong(Options.get("timerStart", "0")); } catch (NumberFormatException e) { start = 0; }
        return Math.max(0, start + minutes() * 60_000L - System.currentTimeMillis());
    }

    static String timerLine() {
        if (minutes() <= 0) return null;
        long min = (left() + 59_999) / 60_000;
        return min == 0 ? "§c§lSpawner leeren!" : "§7Spawner leeren in §f" + (min >= 60 ? min / 60 + "h " : "") + min % 60 + "m";
    }

    /** Einmal melden, wenn die Zeit um ist. */
    static void tick() {
        if (rang || minutes() <= 0 || left() > 0) return;
        rang = true;
        Net.say("§6[Spawner] §fZeit, deine Spawner zu leeren. Im Menü unter Notizen auf „Geleert“ klicken.");
        Minecraft.getInstance().getSoundManager().play(SimpleSoundInstance.forUI(SoundEvents.PLAYER_LEVELUP, 1.0f));
    }
}
