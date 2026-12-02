import { describe, expect, it } from "vitest";
import {
  isValidCid,
  isValidCommitHash,
} from "../../../src/utils/contentHashes";

describe("isValidCid", () => {
  it.each([
    ["Qm" + "a".repeat(44), true],
    ["bafy" + "a".repeat(55), true],
    ["zdj7" + "a".repeat(44), false],
    ["Qmabc", false],
    ["", false],
    [null, false],
    [42, false],
  ])("%s → %s", (value, valid) => {
    expect(isValidCid(value)).toBe(valid);
  });
});

describe("isValidCommitHash", () => {
  it.each([
    ["a".repeat(40), true],
    ["F".repeat(64), true],
    ["a".repeat(7), false],
    ["a".repeat(41), false],
    ["a".repeat(63), false],
    ["g".repeat(40), false],
    ["", false],
    [undefined, false],
  ])("%s → %s", (value, valid) => {
    expect(isValidCommitHash(value)).toBe(valid);
  });
});
