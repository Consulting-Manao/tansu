import { describe, expect, it } from "vitest";
import {
  parseContractOptionString,
  MAX_VOTE_WEIGHT_U32,
} from "../../../src/utils/utils";
import {
  stroopsToTokenUnits,
  toMaxVoteWeightInTokens,
  tokenVoteWeightToContract,
} from "../../../src/service/TokenBalanceService";

it("reads an empty contract option as null", () => {
  for (const empty of [null, "", { tag: "None" }]) {
    expect(parseContractOptionString(empty)).toBeNull();
  }
});

describe("token voting weight", () => {
  const xlm = (tokens: bigint) => tokens * 10_000_000n;

  it("counts whole tokens, floored, up to the contract's u32 weight", () => {
    expect(stroopsToTokenUnits(xlm(10_000n) + 9_999_999n, 7)).toBe(10_000n);
    expect(toMaxVoteWeightInTokens(xlm(100n), 7)).toBe(100);
    expect(toMaxVoteWeightInTokens(0n, 7)).toBe(0);
    expect(
      toMaxVoteWeightInTokens(xlm(BigInt(MAX_VOTE_WEIGHT_U32) + 1n), 7),
    ).toBe(MAX_VOTE_WEIGHT_U32);
    expect(tokenVoteWeightToContract(100)).toBe(100);
  });
});
