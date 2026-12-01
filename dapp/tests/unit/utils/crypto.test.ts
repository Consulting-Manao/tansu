import { beforeAll, describe, expect, it } from "vitest";
import {
  generateRSAKeyPair,
  encryptWithPublicKey,
  decryptWithPrivateKey,
} from "../../../src/utils/crypto";

let keys: Awaited<ReturnType<typeof generateRSAKeyPair>>;
let other: Awaited<ReturnType<typeof generateRSAKeyPair>>;
beforeAll(async () => {
  [keys, other] = await Promise.all([
    generateRSAKeyPair(),
    generateRSAKeyPair(),
  ]);
}, 30_000);

describe("anonymous ballot encryption", () => {
  it("round-trips a UTF-8 ballot with whitespace in imported keys", async () => {
    const message = "approve:1:seed:12345 \u2014 caf\u00e9";
    const publicKey = `  ${keys.publicKey.slice(0, 20)}\n${keys.publicKey.slice(20)} `;
    const privateKey = `\t${keys.privateKey.slice(0, 30)}\n${keys.privateKey.slice(30)} `;
    const ciphertext = await encryptWithPublicKey(message, publicKey);
    expect(ciphertext).not.toBe(message);
    await expect(decryptWithPrivateKey(ciphertext, privateKey)).resolves.toBe(
      message,
    );
  });

  it("round-trips an empty message", async () => {
    const ciphertext = await encryptWithPublicKey("", keys.publicKey);
    await expect(
      decryptWithPrivateKey(ciphertext, keys.privateKey),
    ).resolves.toBe("");
  });

  it("cannot decrypt another project's ballot", async () => {
    const ciphertext = await encryptWithPublicKey("secret", keys.publicKey);
    await expect(
      decryptWithPrivateKey(ciphertext, other.privateKey),
    ).rejects.toThrow();
  });
});
