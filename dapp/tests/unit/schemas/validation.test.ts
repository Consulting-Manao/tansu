import { describe, expect, it } from "vitest";
import {
  validateGithubUrl,
  validateStellarPrincipal,
} from "../../../src/schemas/validation";

// Which references are supported is editLinkFunctions.test.ts: here, the
// messages the forms show.
it("asks for a supported repository", () => {
  expect(validateGithubUrl("https://github.com/example/project")).toBeNull();
  expect(validateGithubUrl("")).toBe("Repository URL is required");
  expect(validateGithubUrl("https://example.org/team/project")).toBe(
    "Repository reference must be a supported Git provider URL or a public Radicle RID/URL",
  );
});

describe("a maintainer, member or voter", () => {
  it("is an account or a smart account", () => {
    expect(validateStellarPrincipal("G" + "A".repeat(55))).toBeNull();
    expect(validateStellarPrincipal("C" + "A".repeat(55))).toBeNull();
  });

  it.each([
    ["", "Stellar address is required"],
    ["CABC", "Stellar address must be 56 characters long"],
    [
      "M" + "A".repeat(55),
      "Enter a valid Stellar account (G...) or contract (C...) address",
    ],
  ])("refuses %j", (input, message) => {
    expect(validateStellarPrincipal(input)).toBe(message);
  });
});
