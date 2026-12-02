import { useStore } from "@nanostores/react";
import { useQuery } from "@tanstack/react-query";
import {
  fetchProposalFromIPFS,
  fetchProposalDiscussionFromIPFS,
  fetchProposalDiscussionSummaryFromIPFS,
  proposalOutcomesQuery,
  proposalQuery,
  resolveDiscussionCid,
} from "@service/ProposalService";
import { projectQuery } from "@service/ProjectService";
import { queryClient } from "@service/queryClient";
import { projectNameFromUrl, proposalIdFromUrl } from "utils/urls";
import { withErrorBoundary } from "components/utils/ErrorBoundary";
import { Card, CardHeader, Loading } from "components/ui";
import Markdown from "components/utils/Markdown";
import React, { useEffect, useState } from "react";
import type { ProposalView } from "types/proposal";
import { getIpfsBasicLink } from "utils/ipfsFunctions";
import { connectedPublicKey } from "utils/store";
import {
  hasUserVoted,
  modifyProposalFromContract,
  modifyProposalToView,
} from "utils/utils";
import DiscussionSection from "./DiscussionSection";
import MaintainerTools from "./MaintainerTools";
import ProposalComments from "./ProposalComments";
import ProposalOutcomes from "./ProposalOutcomes";
import ProposalTally from "./ProposalTally";
import VotingModal from "./VotingModal";
import YourVote from "./YourVote";

/**
 * The proposal page under its head: the tally and the member's vote on the
 * side (first in reading order), and in the main column what execution
 * does, the proposal itself, then, below a rule, what people said about it.
 * On phones the maintainer tools follow the vote; on desktop they sit in
 * the head.
 */
const ProposalPage: React.FC = () => {
  const id = proposalIdFromUrl();
  const projectName = projectNameFromUrl();
  const connectedAddress = useStore(connectedPublicKey);
  const [isVotingModalOpen, setIsVotingModalOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [discussion, setDiscussion] = useState<string | null>(null);
  const [discussionSummary, setDiscussionSummary] = useState<string | null>(
    null,
  );
  const [discussionCid, setDiscussionCid] = useState<string | null>(null);

  const isValidProposalId =
    Number.isInteger(id) && id >= 0 && projectName.length > 0;

  const proposalRead = useQuery(
    { ...proposalQuery(projectName, id), enabled: isValidProposalId },
    queryClient,
  );
  const projectRead = useQuery(
    { ...projectQuery(projectName), enabled: projectName.length > 0 },
    queryClient,
  );
  const projectMaintainers = projectRead.data?.maintainers ?? [];
  const outcomeRead = useQuery(
    { ...proposalOutcomesQuery(projectName, id), enabled: isValidProposalId },
    queryClient,
  );
  const outcome = outcomeRead.isError ? {} : outcomeRead.data;

  const rawProposal = proposalRead.data ?? null;
  const appProposal = rawProposal
    ? modifyProposalFromContract(rawProposal)
    : null;
  const proposal: ProposalView | null = appProposal
    ? modifyProposalToView(appProposal, projectName)
    : null;
  const userHasVoted = hasUserVoted(appProposal?.voteStatus, connectedAddress);

  useEffect(() => {
    const proposalData = proposalRead.data;
    if (!proposalData) return;

    let ignore = false;

    const loadProposalDetails = async () => {
      setDescription("");
      setDiscussion(null);
      setDiscussionSummary(null);
      setDiscussionCid(null);

      const appProposal = modifyProposalFromContract(proposalData);

      if (proposalData.ipfs) {
        const fetchedDescription = await fetchProposalFromIPFS(
          proposalData.ipfs,
        );
        if (!ignore) setDescription(fetchedDescription || "");
      }

      const cid = resolveDiscussionCid(appProposal);
      if (cid) {
        if (!ignore) setDiscussionCid(cid);
        const [thread, summary] = await Promise.all([
          fetchProposalDiscussionFromIPFS(cid),
          fetchProposalDiscussionSummaryFromIPFS(cid),
        ]);
        if (!ignore) {
          setDiscussion(thread);
          setDiscussionSummary(summary);
        }
      }
    };

    void loadProposalDetails();

    return () => {
      ignore = true;
    };
  }, [proposalRead.data]);

  // The head says when there is no such proposal or it could not be read.
  if (proposalRead.isLoading) return <Loading />;
  if (!proposal) return null;

  const isRunning =
    proposal.status === "active" && proposal.endDate * 1000 > Date.now();
  const ipfsLink = proposal.ipfsLink || null;

  return (
    <div className="mx-auto grid w-full max-w-280 gap-6 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[minmax(0,1fr)_22.5rem] lg:px-10">
      <div className="min-w-0 lg:col-start-2 lg:row-start-1">
        <ProposalTally proposal={proposal} maintainers={projectMaintainers}>
          {isRunning && (
            <YourVote
              proposal={proposal}
              maintainers={projectMaintainers}
              onVote={() => setIsVotingModalOpen(true)}
            />
          )}
        </ProposalTally>
      </div>
      <MaintainerTools
        name={projectName}
        id={id}
        where="page"
        className="flex"
      />
      <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-1">
        <ProposalOutcomes outcome={outcome} status={proposal.status} />
        <Card>
          <CardHeader
            title="Description"
            action={
              ipfsLink && (
                <a
                  href={getIpfsBasicLink(ipfsLink)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-small font-semibold text-link underline-offset-2 hover:underline"
                >
                  View on IPFS
                </a>
              )
            }
          />
          {description ? (
            <Markdown
              baseUrl={ipfsLink ? getIpfsBasicLink(ipfsLink) : undefined}
            >
              {description}
            </Markdown>
          ) : (
            <p className="text-ink-muted">
              No description available or IPFS content could not be loaded.
            </p>
          )}
        </Card>
        <div className="mt-4 flex flex-col gap-8 border-t border-line pt-10 empty:hidden">
          <DiscussionSection
            discussion={discussion}
            summary={discussionSummary}
            ipfsCid={discussionCid}
          />
          <ProposalComments proposal={proposal} />
        </div>
      </div>
      {isVotingModalOpen && (
        <VotingModal
          projectName={projectName}
          proposalId={id}
          proposalTitle={proposal.title}
          isVoted={userHasVoted}
          onClose={() => setIsVotingModalOpen(false)}
        />
      )}
    </div>
  );
};

export default withErrorBoundary(ProposalPage);
