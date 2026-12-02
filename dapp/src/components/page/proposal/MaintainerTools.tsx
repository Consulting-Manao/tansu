import cx from "classnames";
import { useStore } from "@nanostores/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import { thresholdQuery } from "@service/AttestationService";
import { projectQuery } from "@service/ProjectService";
import {
  executeDelayQuery,
  proposalOutcomesQuery,
  proposalQuery,
} from "@service/ProposalService";
import { queryClient } from "@service/queryClient";
import { Button } from "components/ui";
import type { EarlyExecution } from "types/proposal";
import { connectedPublicKey } from "utils/store";
import {
  earlyExecution,
  modifyProposalFromContract,
  modifyProposalToView,
} from "utils/utils";
import EarlyExecutionNotice from "./EarlyExecutionNotice";
import ExecuteProposalModal from "./ExecuteProposalModal";
import MarkMaliciousModal from "./MarkMaliciousModal";
import RemoveVoteModal from "./RemoveVoteModal";
import VetoProposalModal from "./VetoProposalModal";

/**
 * What a proposal's maintainers can do while it is pending: execute it once
 * its delay passed (or earlier, with a warning, once enough maintainers
 * voted), remove a ballot, revoke it (spam) or veto it. Execute stays
 * secondary while the vote runs, so that Vote leads. It reads what it needs
 * itself: the page places it in the head on desktop and after the vote on
 * phones, and only one of the two is mounted.
 */
const MaintainerTools = ({
  name,
  id,
  where,
  className,
}: {
  name: string;
  id: number;
  where: "head" | "page";
  className?: string;
}) => {
  const wide = useSyncExternalStore(onWidth, isWide, () => false);
  const address = useStore(connectedPublicKey);
  const [shown, setShown] = useState<
    "execute" | "remove" | "revoke" | "veto" | null
  >(null);
  // Execute opens with what it was shown with: early, or not.
  const [openedEarly, setOpenedEarly] = useState<EarlyExecution | null>(null);
  const raw = useQuery(proposalQuery(name, id), queryClient).data;
  const proposal = raw ? modifyProposalFromContract(raw) : null;
  const view = proposal ? modifyProposalToView(proposal, name) : null;
  const maintainers =
    useQuery(projectQuery(name), queryClient).data?.maintainers ?? [];
  const isPending = view?.status === "active" || view?.status === "voted";
  const enabled = isPending && !!address && maintainers.includes(address);

  const delay = useQuery(
    { ...executeDelayQuery(name, id), enabled },
    queryClient,
  ).data;
  const threshold = useQuery(
    { ...thresholdQuery(name), enabled },
    queryClient,
  ).data;
  const outcome = useQuery(
    { ...proposalOutcomesQuery(name, id), enabled },
    queryClient,
  ).data;
  const executableAt =
    !view || delay === undefined ? undefined : (view.endDate + delay) * 1000;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (executableAt === undefined || executableAt <= now) return;
    // Timers hold at most 2^31 - 1 ms (about 24 days).
    const wait = Math.min(executableAt - now, 2 ** 31 - 1);
    const timer = setTimeout(() => setNow(Date.now()), wait);
    return () => clearTimeout(timer);
  }, [executableAt, now]);

  if (wide !== (where === "head") || !view || !proposal) return null;
  const early = earlyExecution(view, maintainers, threshold, executableAt, now);
  const isRunning = view.status === "active" && view.endDate * 1000 > now;
  const canExecute =
    !!early ||
    (view.status === "voted" &&
      executableAt !== undefined &&
      executableAt <= now);

  // A dialog stays open once the proposal is no longer pending: it shows how
  // its write ended.
  return (
    <>
      {enabled && (
        <section
          aria-label="Maintainer tools"
          className={cx(
            "flex-col gap-3 rounded-card border border-line bg-surface px-5 py-4 shadow-raise",
            className,
          )}
        >
          <p className="font-mono text-label tracking-[0.08em] text-ink-muted uppercase">
            Maintainer tools
          </p>
          {canExecute ? (
            <>
              <Button
                block
                tone={isRunning ? "secondary" : "primary"}
                onClick={() => {
                  setOpenedEarly(early);
                  setShown("execute");
                }}
              >
                Execute proposal
              </Button>
              {early && <EarlyExecutionNotice early={early} />}
            </>
          ) : (
            view.status === "voted" &&
            executableAt !== undefined && (
              <p className="text-small text-ink-muted">
                Can be executed from {new Date(executableAt).toLocaleString()}
              </p>
            )
          )}
          {/* Votes can be removed until the proposal is executed. */}
          <div className="-mx-1.5 flex flex-wrap">
            <Button
              tone="ghost"
              size="sm"
              className="px-1.5!"
              onClick={() => setShown("remove")}
            >
              Remove a vote
            </Button>
            <Button
              tone="danger-ghost"
              size="sm"
              className="px-1.5!"
              onClick={() => setShown("revoke")}
            >
              Revoke proposal
            </Button>
            <Button
              tone="danger-ghost"
              size="sm"
              className="px-1.5!"
              onClick={() => setShown("veto")}
            >
              Veto proposal
            </Button>
          </div>
        </section>
      )}
      {shown === "execute" && (
        <ExecuteProposalModal
          projectName={name}
          proposalId={id}
          proposal={proposal}
          outcome={outcome ?? null}
          voteStatus={view.voteStatus}
          early={openedEarly}
          onClose={() => setShown(null)}
        />
      )}
      {shown === "remove" && (
        <RemoveVoteModal
          projectName={name}
          proposalId={id}
          voteStatus={view.voteStatus}
          onClose={() => setShown(null)}
          onRemoved={() => setShown(null)}
        />
      )}
      {shown === "veto" && (
        <VetoProposalModal
          projectName={name}
          proposalId={id}
          proposalTitle={view.title}
          onClose={() => setShown(null)}
        />
      )}
      {shown === "revoke" && (
        <MarkMaliciousModal
          projectName={name}
          proposalId={id}
          proposalTitle={view.title}
          onClose={() => setShown(null)}
          onMarked={() => setShown(null)}
        />
      )}
    </>
  );
};

// Tailwind's lg breakpoint.
const WIDE = "(min-width: 64rem)";
const isWide = () => window.matchMedia(WIDE).matches;
const onWidth = (change: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
};

export default MaintainerTools;
