// How a locked session can confirm it is still the same person (doc 01
// §11.3), for the unlock screen and the layer over the app.
import "server-only";
import { GOOGLE_FLAG } from "@/lib/auth/social";
import { enabledSocialProviders } from "@/server/auth-social";
import { countUserPasskeys } from "@/server/domain/passkeys";
import { hasSocialLink } from "@/server/domain/social-links";
import { isFlagEnabledForEveryone } from "@/server/flags";

/**
 * Google unlocks an account that linked it, while the deployment has Google
 * and its sign-in is on for everyone (/sign-in/social follows the global
 * value: nobody is signed in to resolve it for).
 */
export async function canUnlockWithGoogle(userId: string): Promise<boolean> {
  if (!enabledSocialProviders().includes("google")) return false;
  const [on, linked] = await Promise.all([
    isFlagEnabledForEveryone(GOOGLE_FLAG),
    hasSocialLink(userId, "google"),
  ]);
  return on && linked;
}

export async function unlockOptions(
  userId: string,
): Promise<{ hasPasskey: boolean; google: boolean }> {
  const [passkeys, google] = await Promise.all([
    countUserPasskeys(userId),
    canUnlockWithGoogle(userId),
  ]);
  return { hasPasskey: passkeys > 0, google };
}
