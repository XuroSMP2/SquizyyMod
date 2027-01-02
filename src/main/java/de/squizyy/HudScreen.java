package de.squizyy;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;

/** HUD-Editor: Anzeigen mit der Maus verschieben. */
public final class HudScreen extends Screen {
    private String held;
    private double offsetX, offsetY;

    HudScreen() { super(Component.literal("HUD verschieben")); }

    @Override protected void init() {
        addRenderableWidget(Button.builder(Component.literal("Zurücksetzen"), b -> Layout.reset())
            .bounds(width / 2 - 104, height - 52, 100, 20).build());
        addRenderableWidget(Button.builder(Component.literal("Fertig"), b -> onClose())
            .bounds(width / 2 + 4, height - 52, 100, 20).build());
    }

    /** Fläche der Anzeige; ist sie gerade nicht sichtbar, ein Platzhalter. */
    private int[] box(int i) {
        int[] box = Layout.boxes.get(Layout.IDS[i]);
        if (box != null) return box;
        String[] saved = Options.get("pos_" + Layout.IDS[i], "").split(",");
        int x = i == 3 ? width - 124 : 4, y = i == 3 ? 4 : 6 + i * 40;
        if (saved.length == 2) try { x = Integer.parseInt(saved[0]); y = Integer.parseInt(saved[1]); }
        catch (NumberFormatException ignored) { }
        return new int[] {x, y, 120, 30};
    }

    // Kein Weichzeichnen, damit man das HUD sieht.
    @Override public void renderBackground(GuiGraphics g, int mouseX, int mouseY, float delta) { }

    @Override public void render(GuiGraphics g, int mouseX, int mouseY, float delta) {
        g.fill(0, 0, width, height, 0x40000000);
        for (int i = 0; i < Layout.IDS.length; i++) {
            int[] b = box(i);
            int color = Layout.IDS[i].equals(held) ? 0xFFFFD94A : Ui.a();
            g.fill(b[0], b[1], b[0] + b[2], b[1] + 1, color);
            g.fill(b[0], b[1] + b[3] - 1, b[0] + b[2], b[1] + b[3], color);
            g.fill(b[0], b[1], b[0] + 1, b[1] + b[3], color);
            g.fill(b[0] + b[2] - 1, b[1], b[0] + b[2], b[1] + b[3], color);
            if (!Layout.boxes.containsKey(Layout.IDS[i])) g.drawString(font, Layout.NAMES[i], b[0] + 5, b[1] + 11, 0xFFFFFFFF);
        }
        g.drawCenteredString(font, "Kästen mit der Maus ziehen", width / 2, height - 68, 0xFFFFFFFF);
        super.render(g, mouseX, mouseY, delta);
    }

    @Override public boolean mouseClicked(MouseButtonEvent event, boolean doubled) {
        if (super.mouseClicked(event, doubled)) return true;
        for (int i = 0; i < Layout.IDS.length; i++) {
            int[] b = box(i);
            if (event.x() >= b[0] && event.x() < b[0] + b[2] && event.y() >= b[1] && event.y() < b[1] + b[3]) {
                held = Layout.IDS[i];
                offsetX = event.x() - b[0];
                offsetY = event.y() - b[1];
                return true;
            }
        }
        return false;
    }

    @Override public boolean mouseDragged(MouseButtonEvent event, double dx, double dy) {
        if (held == null) return super.mouseDragged(event, dx, dy);
        int x = Math.max(0, Math.min(width - 10, (int) (event.x() - offsetX)));
        int y = Math.max(0, Math.min(height - 10, (int) (event.y() - offsetY)));
        Layout.drag.put(held, new int[] {x, y});
        // Platzhalter wandern mit, auch ohne dass das HUD sie zeichnet.
        int[] box = Layout.boxes.get(held);
        if (box != null) { box[0] = x; box[1] = y; }
        return true;
    }

    @Override public boolean mouseReleased(MouseButtonEvent event) {
        if (held != null) {
            int[] at = Layout.drag.remove(held);
            if (at != null) Layout.save(held, at[0], at[1]);
            held = null;
        }
        return super.mouseReleased(event);
    }

    @Override public void removed() { Layout.drag.clear(); }

    @Override public boolean isPauseScreen() { return false; }
}
