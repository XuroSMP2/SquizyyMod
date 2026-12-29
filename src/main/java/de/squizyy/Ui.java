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

    /** Rechteck mit abgerundeten Ecken. */
    static void round(GuiGraphics g, int x, int y, int w, int h, int color) {
        g.fill(x + 2, y, x + w - 2, y + 1, color);
        g.fill(x + 1, y + 1, x + w - 1, y + 2, color);
        g.fill(x, y + 2, x + w, y + h - 2, color);
        g.fill(x + 1, y + h - 2, x + w - 1, y + h - 1, color);
        g.fill(x + 2, y + h - 1, x + w - 2, y + h, color);
    }

    static boolean galaxy() { return theme() == 0; }

    /** Im Galaxy-Thema werden die dunklen Flächen lila und durchscheinend. */
    static int tone(int color) {
        if (!galaxy()) return color;
        return switch (color) {
            case 0xFF141422 -> 0xA00C0922;   // Seitenleiste
            case 0xFF1C1C2C -> 0xB01C1442;   // Zeilen
            case 0xFF171724 -> 0xB0140F33;
            case 0xFF25253A -> 0x903A2A7A;   // Maus darüber
            case 0xFF2C2C44 -> 0xD02A1D5C;   // Knöpfe
            case 0xFF35354F -> 0xFF4A3A8C;   // Feldrand
            case 0xFF181828 -> 0xF00B0822;   // Eingabefeld
            default -> color;
        };
    }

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
        round(g, x, y, w, h, galaxy() ? 0xC0160F38 : 0xD0131320);
        if (galaxy()) g.fill(x + 2, y, x + w - 2, y + 1, 0x70B07CFF);
        g.fillGradient(x, y + 2, x + 2, y + h - 2, a(), b());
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
