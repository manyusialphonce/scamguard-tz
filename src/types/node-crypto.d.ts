declare module "node:crypto" {
  export function pbkdf2(
    password: string | ArrayBufferView,
    salt: string | ArrayBufferView,
    iterations: number,
    keylen: number,
    digest: string,
    callback: (error: Error | null, derivedKey: Uint8Array) => void
  ): void;
}
