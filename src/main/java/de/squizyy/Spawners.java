package de.squizyy;

import com.google.gson.*;
import java.util.*;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.network.chat.Component;
import net.minecraft.world.item.ItemStack;

/** Spawner-Preise und geschätzter Gewinn vom Discord-Bot, für Tooltip, Item-Info und /spawnerinfo. */
public final class Spawners {
    private static final Map<String, String> ENGLISH = Map.ofEntries(Map.entry("eisengolem", "iron golem"), Map.entry("diener", "vindicator"),
        Map.entry("hexe", "witch"), Map.entry("böe", "breeze"), Map.entry("plünderer", "pillager"), Map.entry("wither-skelett", "wither skeleton"),
        Map.entry("ertrunkener", "drowned"), Map.entry("schleim", "slime"), Map.entry("kuh", "cow"), Map.entry("skelettpferd", "skeleton horse"),
        Map.entry("skelett", "skeleton"), Map.entry("spinne", "spider"), Map.entry("schwein", "pig"), Map.entry("schaf", "sheep"));

    static List<JsonObject> all() {
        List<JsonObject> out = new ArrayList<>();
        if (Community.data.has("spawners")) for (JsonElement e : Community.data.getAsJsonArray("spawners")) out.add(e.getAsJsonObject());
        return out;
    }

    private static double number(JsonObject o, String key) {
        JsonElement e = o.get(key);
        return e == null || e.isJsonNull() ? -1 : e.getAsDouble();
    }

    private static String id(JsonObject o) { return o.get("id").getAsString().replace("§", ""); }

    /** Der Spawner, dessen deutscher oder englischer Name im Text steht; der längste Treffer gewinnt. */
    static JsonObject find(String text) {
        String lower = text.toLowerCase(Locale.ROOT).replace('_', ' ');
        JsonObject best = null;
        int length = 0;
        for (JsonObject s : all()) {
            String german = id(s);
            for (String name : new String[]{german, german.replace('-', ' '), ENGLISH.getOrDefault(german, german)}) {
                if (name.length() > length && lower.matches("(?s).*(?<![\\p{L}])" + java.util.regex.Pattern.quote(name) + "(?![\\p{L}]).*")) {
                    best = s;
                    length = name.length();
                }
            }
        }
        return best;
    }

    /** Ankaufs- und Verkaufspreis für die Anzahl, dazu der Gewinn pro Stunde. */
    static List<String> lines(JsonObject s, int count) {
        List<String> out = new ArrayList<>();
        out.add("§d§l" + s.get("name").getAsString().replace("§", "") + "-Spawner");
        price(out, "Wir zahlen dir", "§a", number(s, "buyValue"), count);
        price(out, "Du zahlst uns", "§6", number(s, "sellValue"), count);
        double hour = number(s, "perHour");
        if (hour >= 0) out.add("§7Gewinn: §b" + Value.shortMoney(hour * count) + "/Std §8(geschätzt)");
        double payback = number(s, "paybackHours");
        if (payback >= 0) out.add("§7Bezahlt sich nach: §f" + (payback < 48 ? Math.round(payback) + " Std" : Math.round(payback / 24) + " Tagen"));
        return out;
    }

    private static void price(List<String> out, String label, String color, double value, int count) {
        if (value < 0) return;
        out.add("§7" + label + ": " + color + Value.shortMoney(value) + " §8pro Stück");
        if (count > 1) out.add("§7  für " + count + " Stück: " + color + Value.shortMoney(value * count));
    }

    static void tooltip(ItemStack stack, List<Component> lines) {
        StringBuilder text = new StringBuilder(stack.getHoverName().getString());
        for (Component line : lines) text.append(' ').append(line.getString());
        boolean isSpawner = BuiltInRegistries.ITEM.getKey(stack.getItem()).getPath().equals("spawner");
        if (!isSpawner && !text.toString().toLowerCase(Locale.ROOT).contains("spawner")) return;
        JsonObject s = find(text.toString());
        if (s != null) for (String line : lines(s, stack.getCount())) lines.add(Component.literal(line));
    }
}
