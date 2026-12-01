import { describe, expect, it } from "vitest";

import {
  buildRadicleBrowseUrl,
  getRepositoryCloneCommand,
  getRepositoryIconInfo,
  getRepositoryProvider,
  getRepositorySeedHost,
  isSupportedRepositoryUrl,
  normalizeRepositoryUrl,
  parseRepositoryUrl,
} from "../../../src/utils/editLinkFunctions";

describe("repository icon helpers", () => {
  it("maps supported providers to provider-specific icons", () => {
    expect(getRepositoryProvider("https://github.com/example/project")).toBe(
      "github",
    );
    expect(
      getRepositoryIconInfo("https://gitlab.com/group/subgroup/project").src,
    ).toBe("/icons/logos/gitlab.svg");
    expect(
      getRepositoryIconInfo("https://bitbucket.org/example/project").label,
    ).toBe("Bitbucket");
    expect(
      getRepositoryIconInfo("git@codeberg.org:example/project.git").provider,
    ).toBe("codeberg");
    expect(getRepositoryIconInfo("https://gitea.com/example/project").src).toBe(
      "/icons/logos/gitea.svg",
    );
    expect(getRepositoryProvider("rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5")).toBe(
      "radicle",
    );
    expect(getRepositoryIconInfo("rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5").src).toBe(
      "/icons/logos/radicle.svg",
    );
  });

  it("falls back to the generic repository icon for unknown URLs", () => {
    expect(getRepositoryIconInfo("https://example.org/project/repo")).toEqual({
      src: "/icons/git.svg",
      label: "Repository",
    });
  });
});

// One matrix owns parsing and its public wrappers; the same URLs no longer
// need separate parser, predicate and normalizer test suites.
const gitCases = [
  {
    urls: [
      "https://github.com/example/project",
      "https://github.com/example/project/tree/main",
      "https://github.com/example/project/blob/main/src/index.ts",
      "https://github.com/example/project.git",
      "https://GitHub.com/example/project",
      "https://github.com:443/example/project",
    ],
    expected: {
      host: "github.com",
      normalizedUrl: "https://github.com/example/project",
      projectPath: "example/project",
      owner: "example",
      repoName: "project",
    },
  },
  {
    urls: [
      "https://gitlab.com/group/subgroup/project",
      "https://gitlab.com/group/subgroup/project/-/tree/main",
      "https://gitlab.com/group/subgroup/project/-/blob/main/README.md",
    ],
    expected: {
      host: "gitlab.com",
      normalizedUrl: "https://gitlab.com/group/subgroup/project",
      projectPath: "group/subgroup/project",
      owner: "subgroup",
      repoName: "project",
    },
  },
  {
    urls: ["https://gitlab.com/group/subgroup/hello%20world"],
    expected: {
      host: "gitlab.com",
      normalizedUrl: "https://gitlab.com/group/subgroup/hello%20world",
      projectPath: "group/subgroup/hello world",
      owner: "subgroup",
      repoName: "hello world",
    },
  },
  {
    urls: ["https://codeberg.org/example/na%C3%AFve"],
    expected: {
      host: "codeberg.org",
      normalizedUrl: "https://codeberg.org/example/na%C3%AFve",
      projectPath: "example/na\u00efve",
      owner: "example",
      repoName: "na\u00efve",
    },
  },
  {
    urls: [
      "https://bitbucket.org/workspace/repo",
      "https://bitbucket.org/workspace/repo/src/main/file.ts",
    ],
    expected: {
      host: "bitbucket.org",
      normalizedUrl: "https://bitbucket.org/workspace/repo",
      projectPath: "workspace/repo",
      owner: "workspace",
      repoName: "repo",
    },
  },
  {
    urls: [
      "https://codeberg.org/example/project",
      "https://codeberg.org/example/project/src/branch/main",
      "git@codeberg.org:example/project.git",
    ],
    expected: {
      host: "codeberg.org",
      normalizedUrl: "https://codeberg.org/example/project",
      projectPath: "example/project",
      owner: "example",
      repoName: "project",
    },
  },
  {
    urls: [
      "https://gitea.com/example/project",
      "https://gitea.com/example/project/src/branch/main",
    ],
    expected: {
      host: "gitea.com",
      normalizedUrl: "https://gitea.com/example/project",
      projectPath: "example/project",
      owner: "example",
      repoName: "project",
    },
  },
];

describe("Git repository references", () => {
  for (const { urls, expected } of gitCases) {
    it.each(urls)("parses and normalizes %s", (url) => {
      expect(parseRepositoryUrl(url)).toMatchObject(expected);
      expect(isSupportedRepositoryUrl(url)).toBe(true);
      expect(normalizeRepositoryUrl(url)).toBe(expected.normalizedUrl);
    });
  }
});

const rid = "rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5";
describe("Radicle references", () => {
  it.each([
    [rid, undefined],
    ["rad://z3gqcJUoA1n9HaHKufZs5FCSGazv5", undefined],
    [`https://seed.example/api/v1/repos/${rid}`, "seed.example"],
    ["https://seed.example/z3gqcJUoA1n9HaHKufZs5FCSGazv5.git", "seed.example"],
    [
      "https://radicle.network/nodes/node.example/rad%3Az3gqcJUoA1n9HaHKufZs5FCSGazv5",
      "node.example",
    ],
  ])("preserves the seed of %s", (url, seedHost) => {
    expect(parseRepositoryUrl(url)).toEqual({
      kind: "radicle",
      provider: "radicle",
      normalizedUrl: rid,
      rid,
      ...(seedHost ? { seedHost } : {}),
    });
    expect(isSupportedRepositoryUrl(url)).toBe(true);
    expect(normalizeRepositoryUrl(url)).toBe(rid);
  });
});

describe("invalid repository references", () => {
  it.each([
    "https://github.com:8443/example/project",
    "https://github.com:8080/example/project",
    "https://github.com:22/example/project",
    "http://github.com/example/project",
    "ssh://git@github.com/example/project.git",
    "https://example.org/example/project",
    "https://127.0.0.1/example/project",
    "https://10.0.0.12/example/project",
    "https://github.com/example",
    "not-a-url",
    "",
    null,
    undefined,
    `https://example.org/docs/${rid}`,
    `https://example.org/search?q=${rid}`,
    `https://radicle.network/search?q=${rid}`,
    "rad://z3gqcJUoA1n9HaHKufZs5FCSGazv5/tree/main",
  ])("rejects %s in every entry point", (url) => {
    expect(parseRepositoryUrl(url)).toBeUndefined();
    expect(isSupportedRepositoryUrl(url)).toBe(false);
    expect(normalizeRepositoryUrl(url)).toBeUndefined();
  });
});

describe("Radicle repository helpers", () => {
  it("builds public browse URLs and clone commands for Radicle repositories", () => {
    expect(
      buildRadicleBrowseUrl(
        "rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5",
        "seed.example",
      ),
    ).toBe(
      "https://radicle.network/nodes/seed.example/rad%3Az3gqcJUoA1n9HaHKufZs5FCSGazv5",
    );
    expect(getRepositoryCloneCommand("rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5")).toBe(
      "rad clone rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5",
    );
    expect(buildRadicleBrowseUrl("rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5")).toBe(
      "https://radicle.network/nodes/iris.radicle.network/rad%3Az3gqcJUoA1n9HaHKufZs5FCSGazv5",
    );
    expect(
      getRepositorySeedHost(
        "https://seed.example/api/v1/repos/rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5",
      ),
    ).toBe("seed.example");
  });
});
