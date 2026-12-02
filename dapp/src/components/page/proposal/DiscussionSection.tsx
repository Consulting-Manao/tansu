import { Card, LinkButton } from "components/ui";
import Markdown from "components/utils/Markdown";
import React, { useState } from "react";
import { getIpfsBasicLink } from "utils/ipfsFunctions";

interface DiscussionSectionProps {
  discussion: string | null;
  summary: string | null;
  ipfsCid: string | null;
}

/**
 * The discussion that led to the proposal, below the proposal itself: its
 * summary, and the full thread on demand. Shown only when there is one.
 */
const DiscussionSection: React.FC<DiscussionSectionProps> = ({
  discussion,
  summary,
  ipfsCid,
}) => {
  const [showThread, setShowThread] = useState(false);
  const baseUrl = ipfsCid ? getIpfsBasicLink(ipfsCid) : undefined;

  const hasThread = !!discussion?.trim();
  const hasSummary = !!summary?.trim();
  const hasContent = hasThread || hasSummary;

  // Most proposals have none, and a file the gateway does not have takes a
  // while to give up on: nothing shows until there is something to read.
  if (!hasContent) return null;

  return (
    <section aria-labelledby="discussion-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="discussion-title" className="text-card font-semibold text-ink">
          Discussion
        </h2>
        {ipfsCid && (
          <a
            href={getIpfsBasicLink(ipfsCid)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-small font-semibold text-link underline-offset-2 hover:underline"
          >
            View on IPFS
          </a>
        )}
      </div>
      <Card tone="sunken" className="flex flex-col gap-4">
        {hasSummary && <Markdown baseUrl={baseUrl}>{summary!}</Markdown>}
        {hasThread && (
          <div className="flex flex-col gap-3">
            <LinkButton
              className="self-start"
              onClick={() => setShowThread((v) => !v)}
            >
              {showThread ? "Hide full discussion" : "Show full discussion"}
            </LinkButton>
            {showThread && (
              <Markdown
                className="rounded-control border border-line bg-surface p-4"
                baseUrl={baseUrl}
              >
                {discussion!}
              </Markdown>
            )}
          </div>
        )}
      </Card>
    </section>
  );
};

export default DiscussionSection;
