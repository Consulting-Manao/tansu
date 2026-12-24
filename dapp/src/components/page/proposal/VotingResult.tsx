import { votedTypeLabelMap } from "constants/constants";
import { useMemo, type FC } from "react";
import { VoteType, type VoteStatus } from "types/proposal";
import VoteTypeCheckbox from "./VoteTypeCheckbox";
import { winningOutcome, type Outcome } from "utils/proposalOutcomes";

/** The choice that gives each outcome. */
const VOTE_OF: Record<Outcome, VoteType> = {
  approved: VoteType.APPROVE,
  rejected: VoteType.REJECT,
  cancelled: VoteType.CANCEL,
};

interface Props {
  voteStatus: VoteStatus | undefined;
  status?: string;
  withDetail?: boolean;
  totalVotesOverride?: number;
  // When provided, the per-option numbers shown to users are counts of ballots,
  // not weighted scores. The result still uses weighted scores.
  countsOverride?: { approve: number; reject: number; abstain: number };
}

const VotingResult: FC<Props> = ({
  voteStatus,
  status,
  withDetail,
  totalVotesOverride,
  countsOverride,
}) => {
  const voteResult = useMemo(() => {
    const outcome =
      status === "approved" || status === "rejected" || status === "cancelled"
        ? status
        : voteStatus && winningOutcome(voteStatus);
    return outcome && VOTE_OF[outcome];
  }, [voteStatus, status]);

  const isWinner = (type: VoteType) => voteResult === type;

  const getCardClass = (type: VoteType) => {
    const base =
      "flex flex-col gap-4 min-w-30 p-3 rounded-control transition-colors";

    if (!isWinner(type)) return base;

    const colors =
      type === VoteType.APPROVE
        ? "border-approved bg-success-soft"
        : type === VoteType.REJECT
          ? "border-rejected bg-danger-soft"
          : "border-accent bg-warning-soft";

    return `${base} border ${colors}`;
  };

  return (
    <>
      <div className="flex flex-col md:flex-row gap-4 md:gap-6">
        {voteResult && (
          <div className="flex flex-col gap-4.5">
            <p className="leading-4 text-body text-ink-muted">
              Result of the vote
            </p>
            <div className="flex items-center gap-2">
              <VoteTypeCheckbox
                size="sm"
                voteType={voteResult}
                currentVoteType={voteResult}
              />
              <p
                className={`leading-5 text-card md:text-lead font-medium text-${voteResult}`}
              >
                {votedTypeLabelMap[voteResult]}
              </p>
            </div>
          </div>
        )}
        {withDetail && (
          <div className="flex flex-col gap-4">
            <p className="leading-4 text-body text-ink-muted">
              Total Votes Cast
            </p>
            <p className="leading-6 text-card md:text-lead text-ink">
              {totalVotesOverride !== undefined
                ? totalVotesOverride
                : countsOverride
                  ? countsOverride.abstain +
                    countsOverride.approve +
                    countsOverride.reject
                  : voteStatus &&
                    voteStatus.abstain.score +
                      voteStatus.approve.score +
                      voteStatus.reject.score}
            </p>
          </div>
        )}
      </div>

      {withDetail && (
        <div className="flex flex-col md:flex-row flex-wrap gap-4 md:gap-6 mt-4">
          {/* APPROVE */}
          <div className={getCardClass(VoteType.APPROVE)}>
            <div className="flex items-center justify-between">
              <p className="leading-4 text-body text-approved">Approved</p>
            </div>

            <p className="leading-6 text-card md:text-lead text-ink">
              {countsOverride
                ? countsOverride.approve
                : voteStatus?.approve.score}{" "}
              votes
            </p>
          </div>

          {/* CANCEL */}
          <div className={getCardClass(VoteType.CANCEL)}>
            <div className="flex items-center justify-between">
              <p className="leading-4 text-body text-cancelled">Cancelled</p>
            </div>

            <p className="leading-6 text-card md:text-lead text-ink">
              {countsOverride
                ? countsOverride.abstain
                : voteStatus?.abstain.score}{" "}
              votes
            </p>
          </div>

          {/* REJECT */}
          <div className={getCardClass(VoteType.REJECT)}>
            <div className="flex items-center justify-between">
              <p className="leading-4 text-body text-rejected">Rejected</p>
            </div>

            <p className="leading-6 text-card md:text-lead text-ink">
              {countsOverride
                ? countsOverride.reject
                : voteStatus?.reject.score}{" "}
              votes
            </p>
          </div>
        </div>
      )}
    </>
  );
};

export default VotingResult;
