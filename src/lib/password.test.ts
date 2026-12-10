import { describe, expect, it } from "vitest";
import { derivePasswordKey, PASSWORD_ITERATIONS } from "../../functions/_lib/password";

describe("Cloudflare-compatible password derivation", () => {
  it("uses the supported PBKDF2 iteration ceiling", async () => {
    expect(PASSWORD_ITERATIONS).toBe(100_000);

    const password = "correct horse battery staple";
    const salt = new Uint8Array(16).fill(7);
    const actual = await derivePasswordKey(password, salt, PASSWORD_ITERATIONS);
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );
    const expected = new Uint8Array(await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: PASSWORD_ITERATIONS },
      key,
      256
    ));

    expect(actual).toEqual(expected);
  });

  it("rejects iteration counts above the Cloudflare Workers ceiling before invoking crypto", async () => {
    await expect(derivePasswordKey("password", new Uint8Array(16), 100_001))
      .rejects.toThrow("Invalid PBKDF2 iteration count.");
  });
});
