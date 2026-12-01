import { describe, expect, it } from "vitest";
import {
  OUTCOME_TEMPLATES,
  getOutcomeTemplatesByType,
  getOutcomeTemplateById,
  getOutcomeTemplateFills,
} from "../../../src/constants/outcomeTemplates";
import { validateTextContent } from "../../../src/schemas/validation";

describe("outcome templates", () => {
  it("offers the curated choices in order, only for approval", () => {
    const ids = ["interact-stellar-registry", "public-goods-award"];
    expect(OUTCOME_TEMPLATES.map(({ id }) => id)).toEqual(ids);
    expect(getOutcomeTemplatesByType("approved").map(({ id }) => id)).toEqual(
      ids,
    );
    expect(getOutcomeTemplatesByType("rejected")).toEqual([]);
    expect(getOutcomeTemplatesByType("cancelled")).toEqual([]);
  });

  it.each(OUTCOME_TEMPLATES)(
    "$id is selectable and passes the form's validation",
    (template) => {
      expect(getOutcomeTemplateById(template.id)).toEqual(template);
      expect(template.name.trim()).not.toBe("");
      expect(template.description.trim()).not.toBe("");
      expect(validateTextContent(template.content)).toBeNull();
    },
  );

  it("does not select an unknown template", () => {
    expect(getOutcomeTemplateById("does-not-exist")).toBeUndefined();
  });

  it("pre-fills the registry call and leaves its address for resolution", () => {
    const registry = getOutcomeTemplateById("interact-stellar-registry")!;
    expect(registry.contract).toEqual({
      address: "",
      execute_fn: "publish_hash",
      args: [
        "registry-tansu-manager",
        "GAMPJROHOAW662FINQ4XQOY2ULX5IEGYXCI4SMZYE75EHQBR6PSTJG3M",
        "f13e2e9d329a1b5e72eed4c3203f98c36d513e9915de2482c229fbe4367e6591",
        "0.1.0",
      ],
    });
    expect(getOutcomeTemplateFills(registry)).toEqual([
      "description",
      "contract call",
    ]);
    const grant = getOutcomeTemplateById("public-goods-award")!;
    expect(grant.contract).toBeUndefined();
    expect(getOutcomeTemplateFills(grant)).toEqual(["description"]);
  });
});
