import { beforeAll, expect, it } from "vitest";
import {
  generateRSAKeyPair,
  encryptWithPublicKey,
  decryptWithPrivateKey,
} from "../../../src/utils/crypto";

// 2048-bit keys take a second or more each: two for the file.
let keys: Awaited<ReturnType<typeof generateRSAKeyPair>>;
let other: Awaited<ReturnType<typeof generateRSAKeyPair>>;
beforeAll(async () => {
  [keys, other] = await Promise.all([
    generateRSAKeyPair(),
    generateRSAKeyPair(),
  ]);
}, 30_000);

it("decrypts what its public key encrypted, from keys pasted with whitespace", async () => {
  // A ballot value, as the anonymous vote encrypts it.
  const message = "GABC:project:3:12345";
  const publicKey = `  ${keys.publicKey.slice(0, 20)} \n ${keys.publicKey.slice(20)} `;
  const privateKey = `\t${keys.privateKey.slice(0, 30)}\n${keys.privateKey.slice(30)} `;
  for (const text of [message, ""]) {
    const ciphertext = await encryptWithPublicKey(text, publicKey);
    expect(await decryptWithPrivateKey(ciphertext, privateKey)).toBe(text);
  }
});

it("cannot decrypt with another key", async () => {
  const ciphertext = await encryptWithPublicKey("secret", keys.publicKey);
  await expect(
    decryptWithPrivateKey(ciphertext, other.privateKey),
  ).rejects.toThrow();
});
