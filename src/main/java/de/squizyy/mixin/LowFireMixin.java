package de.squizyy.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import de.squizyy.Low;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.ScreenEffectRenderer;
import net.minecraft.client.renderer.texture.TextureAtlasSprite;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Feuer vor den Augen weiter unten. */
@Mixin(ScreenEffectRenderer.class)
public class LowFireMixin {
    @Inject(method = "renderFire", at = @At("HEAD"))
    private static void squizyy$down(PoseStack pose, MultiBufferSource buffers, TextureAtlasSprite sprite, CallbackInfo ci) {
        pose.pushPose();
        if (Low.fire()) pose.translate(0f, -0.3f, 0f);
    }

    @Inject(method = "renderFire", at = @At("RETURN"))
    private static void squizyy$back(PoseStack pose, MultiBufferSource buffers, TextureAtlasSprite sprite, CallbackInfo ci) {
        pose.popPose();
    }
}
