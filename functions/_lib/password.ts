import { pbkdf2 } from "node:crypto";

export const PASSWORD_ITERATIONS = 100_000;
const PASSWORD_KEY_BYTES = 32;

/**
 * Derive password keys through Workers' Node.js crypto compatibility layer.
 * Cloudflare Workers currently rejects PBKDF2 iteration counts above 100,000,
 * including calls made through node:crypto. Keep the stored hash format and
 * runtime derivation count aligned with that platform ceiling.
 */
export function derivePasswordKey(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  if (!Number.isSafeInteger(iterations) || iterations < 1 || iterations > PASSWORD_ITERATIONS) {
    return Promise.reject(new RangeError("Invalid PBKDF2 iteration count."));
  }

  return new Promise((resolve, reject) => {
    pbkdf2(password, salt, iterations, PASSWORD_KEY_BYTES, "sha256", (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(new Uint8Array(derivedKey));
    });
  });
}
