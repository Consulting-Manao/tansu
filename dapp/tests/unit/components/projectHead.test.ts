import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { projectQuery } from "@service/ProjectService";
import { queryClient } from "@service/queryClient";
import ProjectHead from "components/page/project/ProjectHead";
import { ipfsQuery } from "utils/ipfsFunctions";
import { connectedPublicKey } from "utils/store";
import type { Project } from "../../../packages/tansu";

const MAINTAINER = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const VISITOR = "GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBQ2C";
const VALID_CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";

const makeProject = (name: string): Project => ({
  name,
  config: {
    url: "rad:zssaAF91kxuquZmZCV2SiK2FNX6s",
    ipfs: VALID_CID,
  },
  maintainers: [MAINTAINER],
  sub_projects: [],
});

const SOFTWARE_TOML = `PROJECT_TYPE = "SOFTWARE"

[DOCUMENTATION]
ORG_NAME = "Consulting Manao GmbH"
ORG_DBA = "Stroopies"
ORG_DESCRIPTION = "Promotions of Stroopies, voted by the Pilots"
ORG_URL = "https://radicle.network"
`;

const GENERIC_TOML = `PROJECT_TYPE = "GENERIC"

[DOCUMENTATION]
ORG_NAME = "Consulting Manao GmbH"
ORG_DBA = "Stroopies"
ORG_DESCRIPTION = "Promotions of Stroopies, voted by the Pilots"
`;

function renderHead(
  name: string,
  toml: string,
  connected: string | undefined,
): string {
  vi.stubGlobal("window", { location: { search: `?name=${name}` } });
  connectedPublicKey.set(connected);
  queryClient.setQueryData(projectQuery(name).queryKey, makeProject(name));
  queryClient.setQueryData(ipfsQuery(VALID_CID, "/tansu.toml").queryKey, toml);
  return renderToStaticMarkup(createElement(ProjectHead));
}

describe("ProjectHead", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    connectedPublicKey.set(undefined);
    queryClient.clear();
  });

  it("styles Read the README as a secondary button beside primary Support and hides Project settings for visitors", () => {
    const html = renderHead("stroopies", SOFTWARE_TOML, VISITOR);

    expect(html).toMatch(
      /<button[^>]*bg-action[^>]*>Support the project<\/button>/,
    );
    expect(html).toMatch(
      /<button[^>]*border-line-strong[^>]*bg-surface[^>]*>Read the README<\/button>/,
    );
    expect(html).not.toMatch(
      /<button[^>]*bg-transparent[^>]*>Read the README<\/button>/,
    );
    expect(html).not.toContain('aria-label="Project settings"');
    expect(html).not.toContain("Update config");
    expect(html).not.toContain("Add badge");
    expect(html).not.toContain("Sub-projects");
  });

  it("groups maintainer settings in a dedicated Project settings card separate from public actions", () => {
    const html = renderHead("stroopies", SOFTWARE_TOML, MAINTAINER);

    const settingsMatch = html.match(
      /<section aria-label="Project settings"[^>]*>([\s\S]*?)<\/section>/,
    );
    expect(settingsMatch).not.toBeNull();

    const settingsHtml = settingsMatch![1]!;
    const outsideSettings = html.replace(settingsMatch![0], "");

    expect(outsideSettings).toContain("Support the project");
    expect(outsideSettings).toContain("Read the README");
    expect(outsideSettings).not.toContain("Update config");
    expect(outsideSettings).not.toContain("Add badge");
    expect(outsideSettings).not.toContain("Sub-projects");

    expect(settingsHtml).toContain("Project settings");
    expect(settingsHtml).toMatch(
      /<button[^>]*w-full[^>]*>Update config<\/button>/,
    );
    expect(settingsHtml).toMatch(/<button[^>]*w-full[^>]*>Add badge<\/button>/);
    expect(settingsHtml).toMatch(
      /<button[^>]*w-full[^>]*>Sub-projects<\/button>/,
    );
  });

  it("omits Read the README on non-software projects while keeping Project settings for maintainers", () => {
    const html = renderHead("stroopies-generic", GENERIC_TOML, MAINTAINER);

    expect(html).toContain("Support the project");
    expect(html).not.toContain("Read the README");
    expect(html).toContain('aria-label="Project settings"');
    expect(html).toContain("Update config");
    expect(html).toContain("Add badge");
    expect(html).toContain("Sub-projects");
  });
});
