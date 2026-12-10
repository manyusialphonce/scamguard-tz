/// <reference path="./node-crypto.d.ts" />
import { pbkdf2 } from "node:crypto";

export const PASSWORD_ITERATIONS = 210_000;
const PASSWORD_KEY_BYTES = 32;

/**
 * Derive password keys through Workers' Node.js crypto compatibility layer.
 * Web Crypto in Cloudflare Workers rejects PBKDF2 counts above 100,000;
 * node:crypto supports the existing 210,000-iteration password format.
 */
export function derivePasswordKey(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  if (!Number.isSafeInteger(iterations) || iterations < 1 || iterations > 1_000_000) {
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
