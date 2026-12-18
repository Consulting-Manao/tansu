import { xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import type { Proposal } from "../../../packages/tansu/src/index";
import { decode } from "../../../src/service/ledger";

/**
 * Proposal #0 of `stellarpgq3` on testnet, as the contract stored it before
 * token voting was removed: its `vote_data` still holds `token_contract`.
 * The SDK pairs a struct's map entries with the spec's fields by position
 * (stellar/js-stellar-sdk#1912), so only reading by key decodes it.
 */
const STORED_BEFORE_TOKEN_REMOVAL =
  "AAAAEQAAAAEAAAAHAAAADwAAAAJpZAAAAAAAAwAAAAAAAAAPAAAABGlwZnMAAAAOAAAALlFtUHMxR0dSckVKVXd0QWFUMXBLSEhlNkNIWXRuaGZ4dXpyUEhHcGZXMTR3SG4AAAAAAA8AAAARb3V0Y29tZV9jb250cmFjdHMAAAAAAAABAAAADwAAAAhwcm9wb3NlcgAAABIAAAAAAAAAAIZxeKWNjvHqeKxa+xzwvrINypxsNtSaW1JRAAmrrleRAAAADwAAAAZzdGF0dXMAAAAAABAAAAABAAAAAQAAAA8AAAAIQXBwcm92ZWQAAAAPAAAABXRpdGxlAAAAAAAADgAAAAxTdGVsbGFyY2hhaW4AAAAPAAAACXZvdGVfZGF0YQAAAAAAABEAAAABAAAABAAAAA8AAAANcHVibGljX3ZvdGluZwAAAAAAAAAAAAAAAAAADwAAAA50b2tlbl9jb250cmFjdAAAAAAAAQAAAA8AAAAFdm90ZXMAAAAAAAAQAAAAAQAAAAAAAAAPAAAADnZvdGluZ19lbmRzX2F0AAAAAAAFAAAAAGp7XbA=";

describe("ledger reads", () => {
  it("decode a proposal stored with a field the contract no longer has", () => {
    const stored = xdr.ScVal.fromXdr(STORED_BEFORE_TOKEN_REMOVAL, "base64");
    const proposal = decode<Proposal>(stored, "Proposal");

    expect(proposal.id).toBe(0);
    expect(typeof proposal.title).toBe("string");
    expect(proposal.vote_data.voting_ends_at).toBeTypeOf("bigint");
    expect(Array.isArray(proposal.vote_data.votes)).toBe(true);
    expect(proposal.vote_data).not.toHaveProperty("token_contract");
  });
});
