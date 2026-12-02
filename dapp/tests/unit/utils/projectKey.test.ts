import { expect, it } from "vitest";
import { deriveProjectKey } from "../../../src/utils/projectKey";

// The contract keys a project by keccak256 of its raw, case-sensitive name.
it.each([
  [
    "MyProject",
    "5cf9c0e95198ffeb9ef583d208e91798eb10bbf881ec2526939f24f8049e7556",
  ],
  [
    "myproject",
    "3908577ecee19ec0cddea99cf2a5d669521c838e1f57a619416f1e5311360ba4",
  ],
])("keys %s as the contract does", (name, key) => {
  expect(deriveProjectKey(name).toString("hex")).toBe(key);
});
