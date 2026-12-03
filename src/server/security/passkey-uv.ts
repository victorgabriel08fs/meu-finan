// User verification of a passkey sign-in (doc 01 §11.2): the authenticator
// data's flags say whether the device asked for Face ID, a fingerprint or a
// PIN (UV) or only for a touch (UP). Pure, so it is unit-tested.

/** Offset of the flags byte: after the 32-byte rpIdHash. */
const FLAGS_OFFSET = 32;
/** rpIdHash (32) + flags (1) + signature counter (4). */
const MIN_LENGTH = 37;
const UV_BIT = 0x04;

/**
 * Whether the authenticator data (base64url, as the browser sends it) has the
 * UV flag. Anything malformed is false. Checking before the signature is safe:
 * the data is signed, so a flipped bit fails the verification that follows.
 */
export function hasUserVerification(authenticatorData: unknown): boolean {
  if (typeof authenticatorData !== "string") return false;
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(authenticatorData)) return false;
  const bytes = Buffer.from(authenticatorData, "base64url");
  if (bytes.length < MIN_LENGTH) return false;
  return ((bytes[FLAGS_OFFSET] ?? 0) & UV_BIT) !== 0;
}
