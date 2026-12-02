import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { thresholdQuery } from "@service/AttestationService";
import { projectQuery } from "@service/ProjectService";
import {
  executeDelayQuery,
  proposalQuery,
  vetoQuery,
} from "@service/ProposalService";
import { queryClient } from "@service/queryClient";
import {
  Badge,
  Button,
  Skeleton,
  Timeline,
  type TimelineStep,
} from "components/ui";
import { withErrorBoundary } from "components/utils/ErrorBoundary";
import type { ProposalView } from "types/proposal";
import { formatDateTime } from "utils/formatTimeFunctions";
import {
  memberUrl,
  projectNameFromUrl,
  projectUrl,
  proposalIdFromUrl,
} from "utils/urls";
import {
  capitalizeFirstLetter,
  earlyExecution,
  modifyProposalFromContract,
  modifyProposalToView,
  truncateMiddle,
} from "utils/utils";
import MaintainerTools from "./MaintainerTools";
import VetoNotice from "./VetoNotice";

const when = (seconds: number) =>
  formatDateTime(new Date(seconds * 1000).toISOString());

/**
 * A proposal's life: submitted, its vote, its execution, the outcome; or its
 * vote and a veto that ended it.
 */
const steps = (
  proposal: ProposalView,
  delay: number | undefined,
  vetoedAt: bigint | undefined,
  early: boolean,
) => {
  const ended = proposal.endDate * 1000 <= Date.now();
  if (proposal.status === "vetoed") {
    return [
      { label: "Submitted", state: "done" },
      {
        label: "Voting",
        detail: `${ended ? "Ended" : "Was to end"} ${when(proposal.endDate)}`,
        state: "done",
      },
      {
        label: "Vetoed",
        detail: vetoedAt === undefined ? undefined : when(Number(vetoedAt)),
        state: "now",
      },
    ] satisfies TimelineStep[];
  }
  const executed = ["approved", "rejected", "cancelled"].includes(
    proposal.status,
  );
  const from =
    delay === undefined ? undefined : `From ${when(proposal.endDate + delay)}`;
  return [
    { label: "Submitted", state: "done" },
    {
      label: "Voting",
      detail: `${ended ? "Ended" : "Ends"} ${when(proposal.endDate)}`,
      state: ended ? "done" : "now",
    },
    {
      label: "Execute",
      detail: executed
        ? undefined
        : early
          ? "Open now: maintainer quorum"
          : from,
      state: executed ? "done" : ended ? "now" : "todo",
    },
    {
      label: "Executed",
      detail: executed
        ? capitalizeFirstLetter(proposal.status)
        : "Approved, rejected or cancelled",
      state: executed ? "done" : "todo",
    },
  ] satisfies TimelineStep[];
};

/** The proposal page's head, on the band: what is proposed and where it stands. */
const ProposalHead = () => {
  const name = projectNameFromUrl();
  const id = proposalIdFromUrl();
  const isValid = Number.isInteger(id) && id >= 0 && name.length > 0;
  const proposalRead = useQuery(
    { ...proposalQuery(name, id), enabled: isValid },
    queryClient,
  );
  const raw = proposalRead.data;
  const proposal = raw
    ? modifyProposalToView(modifyProposalFromContract(raw), name)
    : null;
  const delay = useQuery(
    { ...executeDelayQuery(name, id), enabled: !!proposal },
    queryClient,
  ).data;
  const pending = proposal?.status === "active" || proposal?.status === "voted";
  const maintainers = useQuery(
    { ...projectQuery(name), enabled: pending },
    queryClient,
  ).data?.maintainers;
  const threshold = useQuery(
    { ...thresholdQuery(name), enabled: pending },
    queryClient,
  ).data;
  const vetoed = proposal?.status === "vetoed";
  const veto = useQuery(
    { ...vetoQuery(name, id), enabled: vetoed },
    queryClient,
  ).data;

  const back = (
    <a
      href={name ? projectUrl(name, "proposals") : "/"}
      className="inline-flex items-center gap-1.5 self-start text-ui font-semibold text-band-muted no-underline hover:text-band-ink"
    >
      <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4">
        <path
          d="M10 3 5 8l5 5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {name ? `${name} · Proposals` : "Projects"}
    </a>
  );
  const head = (children: ReactNode) => (
    <div className="flex flex-col gap-4 sm:gap-5">
      {back}
      {children}
    </div>
  );
  const title =
    "text-section font-extrabold tracking-[-0.02em] break-words text-band-ink sm:text-title";

  if (isValid && proposalRead.isPending) {
    return head(
      <div className="flex flex-col gap-3">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-9 w-2/3" />
      </div>,
    );
  }
  if (isValid && proposalRead.isError && !raw) {
    return head(
      <>
        <h1 className={title}>Proposal {id}</h1>
        <p className="text-band-muted" role="alert">
          Could not load the proposal: {proposalRead.error.message}
        </p>
        <Button
          tone="secondary"
          className="self-start"
          onClick={() => proposalRead.refetch()}
        >
          Retry
        </Button>
      </>,
    );
  }
  if (!proposal) {
    return head(<h1 className={title}>Proposal not found</h1>);
  }

  return head(
    <div className="flex items-start gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-4 sm:gap-5">
        <div className="flex max-w-190 flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <Badge tone="accent">Proposal #{proposal.id}</Badge>
            <Badge>
              {proposal.publicVoting ? "Public vote" : "Anonymous vote"}
            </Badge>
            {vetoed && <Badge tone="danger">Vetoed</Badge>}
          </div>
          <h1 className={title}>{proposal.title}</h1>
          <p className="text-band-muted">
            Proposed by{" "}
            <a
              href={memberUrl(proposal.proposer)}
              className="font-mono text-link underline-offset-2 hover:underline"
            >
              {truncateMiddle(proposal.proposer, 16)}
            </a>
          </p>
        </div>
        <div className="mt-2">
          <Timeline
            label="Proposal"
            steps={steps(
              proposal,
              delay,
              veto?.vetoed_at,
              !!earlyExecution(
                proposal,
                maintainers ?? [],
                threshold,
                delay === undefined
                  ? undefined
                  : (proposal.endDate + delay) * 1000,
                Date.now(),
              ),
            )}
          />
        </div>
        {vetoed && <VetoNotice name={name} id={id} />}
      </div>
      {/* On phones they follow the vote, under the head. */}
      <MaintainerTools
        name={name}
        id={id}
        where="head"
        className="flex w-90 shrink-0"
      />
    </div>,
  );
};

export default withErrorBoundary(ProposalHead);
