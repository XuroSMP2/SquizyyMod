package de.squizyy;

import net.fabricmc.fabric.api.event.client.player.ClientPreAttackCallback;
import net.fabricmc.fabric.api.event.player.UseBlockCallback;
import net.fabricmc.fabric.api.event.player.UseItemCallback;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.Component;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.*;

/** Anti-Break: Mit fast kaputtem Werkzeug wird nicht mehr abgebaut, angegriffen oder benutzt. */
public final class AntiBreak {
    private static final int[] LIMITS = {5, 10, 25, 50, 100};

    static int limit() {
        int value = Features.number("antibreak.limit");
        return value > 0 ? value : 10;
    }

    static void nextLimit() {
        int next = LIMITS[0];
        for (int value : LIMITS) if (value > limit()) { next = value; break; }
        Options.set("antibreak.limit", String.valueOf(next));
    }

    private static boolean almostBroken(ItemStack s) {
        return Options.on("antibreak") && s.isDamageableItem() && s.getMaxDamage() - s.getDamageValue() <= limit();
    }

    private static void warn(Player player, ItemStack s) {
        player.displayClientMessage(Component.literal("§cAnti-Break: §f" + s.getHoverName().getString() + " §7ist fast kaputt ("
            + (s.getMaxDamage() - s.getDamageValue()) + ")"), true);
    }

    static void init() {
        ClientPreAttackCallback.EVENT.register((mc, player, clicks) -> {
            ItemStack s = player.getMainHandItem();
            if (!almostBroken(s)) return false;
            warn(player, s);
            return true;
        });
        UseItemCallback.EVENT.register((player, level, hand) -> {
            ItemStack s = player.getItemInHand(hand);
            // Schild und Rüstung bleiben benutzbar, ohne Schutz wäre man wehrlos.
            if (!level.isClientSide() || !almostBroken(s) || !(s.getItem() instanceof BowItem || s.getItem() instanceof CrossbowItem
                    || s.getItem() instanceof TridentItem || s.getItem() instanceof FishingRodItem)) return InteractionResult.PASS;
            warn(player, s);
            return InteractionResult.FAIL;
        });
        UseBlockCallback.EVENT.register((player, level, hand, hit) -> {
            ItemStack s = player.getItemInHand(hand);
            // Kisten und andere Blöcke mit Inhalt lassen sich trotzdem öffnen.
            if (!level.isClientSide() || !almostBroken(s) || level.getBlockEntity(hit.getBlockPos()) != null
                    || !(s.getItem() instanceof ShovelItem || s.getItem() instanceof AxeItem || s.getItem() instanceof HoeItem
                    || s.getItem() instanceof FlintAndSteelItem || s.getItem() instanceof ShearsItem)) return InteractionResult.PASS;
            warn(player, s);
            return InteractionResult.FAIL;
        });
    }
}
