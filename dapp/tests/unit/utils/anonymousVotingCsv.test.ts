import { describe, expect, it } from "vitest";
import {
  escapeCsvValue,
  buildDecodedVotesCsv,
} from "../../../src/utils/anonymousVotingCsv";
import type { DecodedVote } from "../../../src/utils/anonymousVoting";

it.each([
  ["plain", "plain"],
  ["a,b", '"a,b"'],
  ["line1\nline2", '"line1\nline2"'],
  ['say "hi"', '"say ""hi"""'],
  [0, "0"],
  [null, ""],
])("escapes %j as %s", (value, cell) => {
  expect(escapeCsvValue(value)).toBe(cell);
});

describe("buildDecodedVotesCsv", () => {
  const HEADER = "Address,Vote,Weight,Votes (A/R/Abs),Seeds (A/R/Abs)";

  it("writes a row per ballot, with its values and full-size seeds", () => {
    const seed = (1n << 254n) + 7n;
    const votes: DecodedVote[] = [
      {
        address: "GAAA",
        vote: "approve",
        weight: 5,
        outcomeWeights: [1n, 0n, 0n],
        outcomeSeeds: [seed, 1n, 2n],
      },
      {
        address: "GBBB",
        vote: "reject",
        weight: 3,
        outcomeWeights: [0n, 1n, 0n],
        outcomeSeeds: [0n, 99n, 0n],
      },
    ];
    expect(buildDecodedVotesCsv(votes).split("\n")).toEqual([
      HEADER,
      `GAAA,approve,5,1/0/0,${seed}/1/2`,
      "GBBB,reject,3,0/1/0,0/99/0",
    ]);
  });

  it("is the header alone without ballots", () => {
    expect(buildDecodedVotesCsv([])).toBe(HEADER);
  });
});
