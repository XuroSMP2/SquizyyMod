package de.squizyy;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.resources.Identifier;

/** Farbthemen und Zeichenhilfen. */
public final class Ui {
    static final String[] NAMES = {"Galaxy", "Ozean", "Lava", "Smaragd"};
    private static final int[][] THEMES = {
        {0xFFB07CFF, 0xFFFF6FD8}, {0xFF2F80FF, 0xFF2FE6D0}, {0xFFFF4D4D, 0xFFFFB13D}, {0xFF1FBF6B, 0xFFB6F35A}};

    static int theme() {
        try { return Math.floorMod(Integer.parseInt(Options.get("theme", "0")), THEMES.length); }
        catch (NumberFormatException e) { return 0; }
    }
    static int a() { return THEMES[theme()][0]; }
    static int b() { return THEMES[theme()][1]; }

    // Flächen des SquizyyClient: ruhig und deckend, Farbe nur für das, was aktiv ist.
    static final int WINDOW = 0xD8100C1C, SIDEBAR = 0xB00A0713, SURFACE = 0xF01A1530, HOVER = 0xF0261F45,
        BORDER = 0xFF2F2753, OFF = 0xFF423A60, MUTED = 0xFF948EB4;

    /** Rechteck mit abgerundeten Ecken. */
    static void round(GuiGraphics g, int x, int y, int w, int h, int color) {
        int[] inset = h >= 12 ? new int[]{3, 2, 1} : h >= 7 ? new int[]{2, 1} : new int[]{1};
        int n = inset.length;
        for (int i = 0; i < n; i++) {
            g.fill(x + inset[i], y + i, x + w - inset[i], y + i + 1, color);
            g.fill(x + inset[i], y + h - 1 - i, x + w - inset[i], y + h - i, color);
        }
        g.fill(x, y + n, x + w, y + h - n, color);
    }

    /** Fläche mit dünnem Rand. */
    static void panel(GuiGraphics g, int x, int y, int w, int h, int fill, int border) {
        round(g, x, y, w, h, border);
        round(g, x + 1, y + 1, w - 2, h - 2, fill);
    }

    /** Schiebeschalter, 18 x 10 Pixel. */
    static void toggle(GuiGraphics g, int x, int y, boolean on) {
        round(g, x, y, 18, 10, on ? a() : OFF);
        round(g, on ? x + 9 : x + 1, y + 1, 8, 8, on ? 0xFFFFFFFF : 0xFFBDB8D6);
    }

    static boolean galaxy() { return theme() == 0; }

    private static final Identifier SPACE = Identifier.fromNamespaceAndPath("squizyymod", "textures/gui/galaxy.png");

    /** Sternenhimmel wie auf Nexo Market: Bild, funkelnde Sterne und eine Sternschnuppe. */
    static void space(GuiGraphics g, int x, int y, int w, int h) {
        g.blit(RenderPipelines.GUI_TEXTURED, SPACE, x, y, 0f, 0f, w, h, 880, 520, 880, 520);
        long now = System.currentTimeMillis();
        for (int i = 0; i < 28; i++) {
            int sx = x + 2 + Math.floorMod(i * 7919, w - 4), sy = y + 2 + Math.floorMod(i * 4813 + i * i * 37, h - 4);
            double light = (Math.sin(now / 600.0 + i * 1.7) + 1) / 2;
            int color = (int) (40 + 200 * light) << 24 | (i % 3 == 0 ? 0xFFC2EF : 0xFFFFFF);
            g.fill(sx, sy, sx + 1, sy + 1, color);
            if (i % 7 == 0 && light > 0.7) {
                g.fill(sx - 2, sy, sx + 3, sy + 1, color);
                g.fill(sx, sy - 2, sx + 1, sy + 3, color);
            }
        }
        // Alle sieben Sekunden eine Sternschnuppe.
        float t = (now % 7000) / 900f;
        if (t < 1) {
            int hx = x + w - 20 - (int) (t * w * 0.5f), hy = y + 30 + (int) (t * h * 0.35f);
            for (int i = 0; i < 18; i++) {
                int px = hx + i * 2, py = hy - i;
                if (px >= x && px < x + w - 1 && py >= y && py < y + h) g.fill(px, py, px + 2, py + 1, (int) (220 * (1 - t) * (1 - i / 18f)) << 24 | 0xFFFFFF);
            }
        }
    }

    /** Kleiner Planet, Farbe und Ring hängen am Namen. */
    static void planet(GuiGraphics g, int x, int y, String name) {
        int[] colors = {0xB07CFF, 0xFF6FD8, 0x4FC3FF, 0x5FE39A, 0xFFD54A, 0xFF8A4A, 0xFF5E78};
        int hash = Math.floorMod(name.hashCode(), 997), color = colors[hash % colors.length];
        round(g, x, y, 7, 7, 0xFF000000 | color);
        g.fill(x + 2, y + 1, x + 4, y + 3, 0xA0FFFFFF);
        g.fill(x + 2, y + 5, x + 6, y + 6, 0x60000000);
        if (hash % 3 == 0) {
            g.fill(x - 2, y + 4, x + 3, y + 5, 0xE0FFFFFF);
            g.fill(x + 3, y + 3, x + 9, y + 4, 0xE0FFFFFF);
        }
    }

    static void card(GuiGraphics g, int x, int y, int w, int h) {
        panel(g, x, y, w, h, SURFACE, BORDER);
    }

    /** Waagerechter Farbverlauf. */
    static void gradient(GuiGraphics g, int x, int y, int w, int h) {
        int c1 = a(), c2 = b();
        for (int i = 0; i < w; i += 2) {
            int color = 0xFF000000;
            for (int shift = 0; shift <= 16; shift += 8) {
                int from = c1 >> shift & 255, to = c2 >> shift & 255;
                color |= (from + (to - from) * i / w) << shift;
            }
            g.fill(x + i, y, x + Math.min(i + 2, w), y + h, color);
        }
    }
}
