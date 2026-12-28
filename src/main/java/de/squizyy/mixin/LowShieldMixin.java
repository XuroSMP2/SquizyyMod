package de.squizyy.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import de.squizyy.Low;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.ItemInHandRenderer;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyVariable;

/** Schild tiefer in der Hand, damit man mehr sieht. */
@Mixin(ItemInHandRenderer.class)
public class LowShieldMixin {
    // Das vierte float ist, wie weit der Gegenstand gerade abgesenkt ist.
    @ModifyVariable(method = "renderArmWithItem", at = @At("HEAD"), argsOnly = true, ordinal = 3)
    private float squizyy$lower(float equip, AbstractClientPlayer player, float partialTick, float pitch, InteractionHand hand,
                                float swing, ItemStack stack, float original, PoseStack pose, SubmitNodeCollector collector, int light) {
        return stack.is(Items.SHIELD) && Low.shield() ? equip + 0.3f : equip;
    }
}
