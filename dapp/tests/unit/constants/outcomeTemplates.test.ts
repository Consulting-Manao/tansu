import { expect, it } from "vitest";
import {
  getOutcomeTemplatesByType,
  getOutcomeTemplateFills,
} from "../../../src/constants/outcomeTemplates";
import { validateTextContent } from "../../../src/schemas/validation";

it("offers the curated templates for an approved outcome only", () => {
  const [registry, award, ...rest] = getOutcomeTemplatesByType("approved");
  expect(rest).toEqual([]);
  expect(getOutcomeTemplatesByType("rejected")).toEqual([]);
  expect(getOutcomeTemplatesByType("cancelled")).toEqual([]);

  // The Registry call is filled in; its address resolves from the name.
  expect(registry!.id).toBe("interact-stellar-registry");
  expect(registry!.contract).toEqual({
    address: "",
    execute_fn: "publish_hash",
    args: [
      "registry-tansu-manager",
      "GAMPJROHOAW662FINQ4XQOY2ULX5IEGYXCI4SMZYE75EHQBR6PSTJG3M",
      "f13e2e9d329a1b5e72eed4c3203f98c36d513e9915de2482c229fbe4367e6591",
      "0.1.0",
    ],
  });
  expect(getOutcomeTemplateFills(registry!)).toEqual([
    "description",
    "contract call",
  ]);
  expect(award!.id).toBe("public-goods-award");
  expect(getOutcomeTemplateFills(award!)).toEqual(["description"]);

  // A template's text passes the form's own check.
  for (const template of [registry!, award!]) {
    expect(validateTextContent(template.content)).toBeNull();
  }
});
