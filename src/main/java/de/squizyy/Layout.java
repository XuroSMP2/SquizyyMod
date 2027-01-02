package de.squizyy;

import java.util.HashMap;
import java.util.Map;
import net.minecraft.client.gui.GuiGraphics;

/** Wo die HUD-Anzeigen stehen. Ohne eigene Position gilt der gewohnte Platz. */
public final class Layout {
    static final String[] IDS = {"coords", "armor", "info", "event"};
    static final String[] NAMES = {"Koordinaten", "Rüstung", "Infos", "Auktion / Giveaway"};
    /** Zuletzt gezeichnete Fläche je Anzeige: {x, y, Breite, Höhe}. */
    static final Map<String, int[]> boxes = new HashMap<>();
    /** Wird gerade gezogen: noch nicht gespeicherte Positionen. */
    static final Map<String, int[]> drag = new HashMap<>();

    static boolean moved(String id) { return drag.containsKey(id) || !Options.get("pos_" + id, "").isEmpty(); }

    static int[] place(GuiGraphics g, String id, int x, int y, int w, int h) {
        int[] own = drag.get(id);
        if (own == null) {
            String[] saved = Options.get("pos_" + id, "").split(",");
            if (saved.length == 2) try { own = new int[] {Integer.parseInt(saved[0]), Integer.parseInt(saved[1])}; }
            catch (NumberFormatException ignored) { }
        }
        if (own != null) { x = own[0]; y = own[1]; }
        // Nie außerhalb des Bildschirms.
        x = Math.max(0, Math.min(x, g.guiWidth() - w));
        y = Math.max(0, Math.min(y, g.guiHeight() - h));
        int[] box = {x, y, w, h};
        boxes.put(id, box);
        return box;
    }

    static void save(String id, int x, int y) { Options.set("pos_" + id, x + "," + y); }

    static void reset() {
        for (String id : IDS) Options.set("pos_" + id, "");
        drag.clear();
        boxes.clear();
    }
}
