import { useStore } from "@nanostores/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { votingPowerQuery } from "@service/MemberService";
import { queryClient } from "@service/queryClient";
import { connect } from "@service/walletService";
import { Button, LinkButton } from "components/ui";
import { CheckCircleIcon } from "components/ui/icons";
import type { ProposalView } from "types/proposal";
import { connectedPublicKey } from "utils/store";
import { hasUserVoted } from "utils/utils";
import ConflictOfInterestModal from "./ConflictOfInterestModal";

/**
 * The connected member's part in a running vote, under the tally: Vote (the
 * wallet picker comes first without a wallet), their weight and the
 * conflict-of-interest declaration; once they voted, one line. On phones,
 * once this has scrolled away, a Vote bar stays at the bottom until they
 * voted.
 */
const YourVote = ({
  proposal,
  maintainers,
  onVote,
}: {
  proposal: ProposalView;
  maintainers: string[];
  onVote: () => void;
}) => {
  const address = useStore(connectedPublicKey);
  const [conflict, setConflict] = useState(false);
  const [away, setAway] = useState(false);
  const here = useRef<HTMLDivElement>(null);
  const voted = hasUserVoted(proposal.voteStatus, address);
  const power = useQuery(
    {
      ...votingPowerQuery(proposal.projectName, address ?? ""),
      enabled: !!address,
    },
    queryClient,
  ).data;

  useEffect(() => {
    const node = here.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) =>
      setAway(!entry!.isIntersecting),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // The bar covers the page's end and whatever is focused under it.
  const bar = away && !voted;
  useEffect(() => {
    if (!bar || window.matchMedia("(min-width: 64rem)").matches) return;
    const { documentElement, body } = document;
    documentElement.style.scrollPaddingBottom = "6rem";
    body.style.paddingBottom = "5rem";
    return () => {
      documentElement.style.scrollPaddingBottom = "";
      body.style.paddingBottom = "";
    };
  }, [bar]);

  const vote = async () => {
    if (!address) {
      try {
        await connect();
      } catch {
        // Closing the wallet picker is not an error.
        return;
      }
    }
    onVote();
  };

  return (
    <div
      ref={here}
      className="mt-4 flex flex-col gap-4 border-t border-line pt-4"
    >
      <p className="font-mono text-label tracking-[0.08em] text-ink-muted uppercase">
        Your vote
      </p>
      {voted ? (
        <p className="flex items-center gap-2 font-semibold">
          <span className="text-success">
            <CheckCircleIcon />
          </span>
          Already voted
        </p>
      ) : (
        <>
          <Button size="lg" block onClick={vote}>
            Vote
          </Button>
          {power !== undefined && (
            <p className="figures-tabular text-small text-ink-muted">
              Your badges give you a weight of up to{" "}
              {Number(power).toLocaleString()}. A vote cannot be changed.
            </p>
          )}
          <LinkButton className="self-start" onClick={() => setConflict(true)}>
            Conflict of interest
          </LinkButton>
        </>
      )}
      {bar && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-raise lg:hidden">
          <Button size="lg" block onClick={vote}>
            Vote
          </Button>
        </div>
      )}
      {conflict && (
        <ConflictOfInterestModal
          projectName={proposal.projectName}
          proposalId={proposal.id}
          maintainers={maintainers}
          connectedAddress={address ?? null}
          onClose={() => setConflict(false)}
        />
      )}
    </div>
  );
};

export default YourVote;
