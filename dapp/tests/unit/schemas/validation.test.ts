import { describe, expect, it } from "vitest";
import {
  stellarAddressSchema,
  stellarPrincipalSchema,
  validateGithubUrl,
  validateStellarPrincipal,
  validateMaintainerAddress,
} from "../../../src/schemas/validation";

const account = "G" + "A".repeat(55);
const contract = "C" + "A".repeat(55);

it("rejects non-string principals without coercing them to an address", () => {
  // Form wrappers take strings; the exported schema also receives raw data.
  for (const value of [null, undefined, { toString: () => account }]) {
    expect(stellarPrincipalSchema.safeParse(value).success).toBe(false);
  }
});

describe("repository field", () => {
  // The provider/URL matrix belongs to editLinkFunctions.test.ts. Here the
  // form's contract is a nullable error message, including its required rule.
  it("accepts a supported repository and reports required/invalid input", () => {
    expect(validateGithubUrl("https://github.com/example/project")).toBeNull();
    expect(validateGithubUrl("")).toBe("Repository URL is required");
    expect(validateGithubUrl("https://example.org/team/project")).toBe(
      "Repository reference must be a supported Git provider URL or a public Radicle RID/URL",
    );
  });
});

describe("account-only fields", () => {
  it.each([
    [account, true],
    [contract, false],
    ["", false],
    ["GABC", false],
    ["M" + "A".repeat(55), false],
  ])("validates %s", (input, valid) => {
    expect(stellarAddressSchema.safeParse(input).success).toBe(valid);
  });
});

describe.each([
  ["member/voter", validateStellarPrincipal],
  ["maintainer", validateMaintainerAddress],
] as const)("%s addresses", (_, validate) => {
  it("accepts both accounts and smart accounts", () => {
    expect(validate(account)).toBeNull();
    expect(validate(contract)).toBeNull();
  });

  it.each([
    ["", "Stellar address is required"],
    ["CABC", "Stellar address must be 56 characters long"],
    ["not-an-address", "Stellar address must be 56 characters long"],
    [
      "M" + "A".repeat(55),
      "Enter a valid Stellar account (G...) or contract (C...) address",
    ],
  ])("explains why %s is invalid", (input, message) => {
    expect(validate(input)).toBe(message);
  });
});
