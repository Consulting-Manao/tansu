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

const rid = "rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5";

// Each reference a maintainer may paste, and the repository it names.
describe.each([
  {
    urls: [
      "https://github.com/example/project",
      "https://github.com/example/project/tree/main",
      "https://github.com/example/project/blob/main/src/index.ts",
      "https://github.com/example/project.git",
      "https://GitHub.com/example/project",
      "https://github.com:443/example/project",
    ],
    repository: {
      host: "github.com",
      normalizedUrl: "https://github.com/example/project",
      projectPath: "example/project",
      owner: "example",
      repoName: "project",
    },
  },
  {
    urls: [
      "https://gitlab.com/group/subgroup/project/-/tree/main",
      "https://gitlab.com/group/subgroup/project/-/blob/main/README.md",
    ],
    repository: {
      host: "gitlab.com",
      normalizedUrl: "https://gitlab.com/group/subgroup/project",
      projectPath: "group/subgroup/project",
      owner: "subgroup",
      repoName: "project",
    },
  },
  {
    urls: ["https://gitlab.com/group/subgroup/hello%20world"],
    repository: {
      normalizedUrl: "https://gitlab.com/group/subgroup/hello%20world",
      projectPath: "group/subgroup/hello world",
      repoName: "hello world",
    },
  },
  {
    urls: ["https://codeberg.org/example/na%C3%AFve"],
    repository: {
      normalizedUrl: "https://codeberg.org/example/na%C3%AFve",
      repoName: "naïve",
    },
  },
  {
    urls: ["https://bitbucket.org/workspace/repo/src/main/file.ts"],
    repository: {
      host: "bitbucket.org",
      normalizedUrl: "https://bitbucket.org/workspace/repo",
    },
  },
  {
    urls: [
      "https://codeberg.org/example/project/src/branch/main",
      "git@codeberg.org:example/project.git",
    ],
    repository: {
      host: "codeberg.org",
      normalizedUrl: "https://codeberg.org/example/project",
    },
  },
  {
    urls: ["https://gitea.com/example/project/src/branch/main"],
    repository: { normalizedUrl: "https://gitea.com/example/project" },
  },
  ...[
    [rid, undefined],
    ["rad://z3gqcJUoA1n9HaHKufZs5FCSGazv5", undefined],
    [`https://seed.example/api/v1/repos/${rid}`, "seed.example"],
    ["https://seed.example/z3gqcJUoA1n9HaHKufZs5FCSGazv5.git", "seed.example"],
    [
      "https://radicle.network/nodes/node.example/rad%3Az3gqcJUoA1n9HaHKufZs5FCSGazv5",
      "node.example",
    ],
  ].map(([url, seedHost]) => ({
    urls: [url!],
    // The whole parse: a seed only when the reference names one.
    repository: {
      kind: "radicle",
      provider: "radicle",
      normalizedUrl: rid,
      rid,
      ...(seedHost && { seedHost }),
    },
  })),
])("$repository.normalizedUrl", ({ urls, repository }) => {
  it.each(urls)("is named by %s", (url) => {
    const parsed = parseRepositoryUrl(url);
    if ("rid" in repository) expect(parsed).toEqual(repository);
    else expect(parsed).toMatchObject(repository);
    expect(isSupportedRepositoryUrl(url)).toBe(true);
    expect(normalizeRepositoryUrl(url)).toBe(repository.normalizedUrl);
  });
});

it.each([
  "https://github.com:8443/example/project",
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
  // A RID in an unrelated page is not a Radicle repository.
  `https://example.org/docs/${rid}`,
  `https://radicle.network/search?q=${rid}`,
  "rad://z3gqcJUoA1n9HaHKufZs5FCSGazv5/tree/main",
])("names no repository: %s", (url) => {
  expect(parseRepositoryUrl(url)).toBeUndefined();
  expect(isSupportedRepositoryUrl(url)).toBe(false);
  expect(normalizeRepositoryUrl(url)).toBeUndefined();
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
