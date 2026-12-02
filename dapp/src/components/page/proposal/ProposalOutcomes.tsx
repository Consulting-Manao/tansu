import { StrKey } from "@stellar/stellar-sdk";
import cx from "classnames";
import { useEffect, useState } from "react";
import JsonView from "react18-json-view";
import { getContractFunctions } from "@service/ContractIntrospectionService";
import { Badge, Card, CardHeader, Dialog, LinkButton } from "components/ui";
import type {
  OutcomeContract,
  ProposalOutcome,
  ProposalView,
} from "types/proposal";
import { parseToLosslessJson } from "utils/passToLosslessJson";
import { getStellarExpertUrl } from "utils/urls";
import "react18-json-view/src/style.css";

const OUTCOME_TYPES = ["approved", "rejected", "cancelled"] as const;
type OutcomeType = (typeof OUTCOME_TYPES)[number];
type Detail = NonNullable<ProposalOutcome[OutcomeType]>;

const usable = (detail: Detail | undefined): detail is Detail =>
  !!detail &&
  !!(detail.description?.trim() || detail.contract || detail.xdr?.trim());

/**
 * What executing the proposal does, one row per result: the sentence its
 * author wrote, and under it, in small type, the call it makes. The result
 * that ran is marked once the proposal is executed.
 */
const ProposalOutcomes = ({
  outcome,
  status,
}: {
  outcome: ProposalOutcome | undefined;
  status: ProposalView["status"];
}) => {
  const rows = OUTCOME_TYPES.filter((type) => usable(outcome?.[type]));
  return (
    <Card aria-labelledby="outcomes-title">
      <CardHeader
        title={<span id="outcomes-title">Outcomes</span>}
        action={
          <span className="text-small text-ink-muted">What execution does</span>
        }
      />
      {status === "vetoed" && (
        <p className="mb-3 text-small text-ink-muted">
          Vetoed: none of these outcomes runs.
        </p>
      )}
      {outcome === undefined ? (
        <p className="text-ink-muted">Loading the outcomes…</p>
      ) : rows.length === 0 ? (
        <p className="text-ink-muted">
          No outcome data available or IPFS content could not be loaded.
        </p>
      ) : (
        <div className="flex flex-col">
          {rows.map((type) => (
            <OutcomeRow
              key={type}
              type={type}
              detail={outcome[type]!}
              executed={status === type}
            />
          ))}
        </div>
      )}
    </Card>
  );
};

export default ProposalOutcomes;

const DOTS: Record<OutcomeType, string> = {
  approved: "bg-vote-approve",
  rejected: "bg-vote-reject",
  cancelled: "bg-vote-abstain",
};

const shown = (arg: unknown) => {
  const value =
    arg && typeof arg === "object" && "value" in arg
      ? (arg as { value: unknown }).value
      : arg;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

const OutcomeRow = ({
  type,
  detail,
  executed,
}: {
  type: OutcomeType;
  detail: Detail;
  executed: boolean;
}) => {
  const [xdr, setXdr] = useState<unknown>(null);
  const [showXdr, setShowXdr] = useState(false);
  const [paramNames, setParamNames] = useState<string[] | null>(null);
  const contract: OutcomeContract | undefined = detail.contract;

  // The decoder is 3.5 MB of WebAssembly: loaded only for an XDR outcome.
  useEffect(() => {
    if (!detail.xdr) return;
    let live = true;
    import("utils/stellarXdr")
      .then(async (StellarXdr) => {
        await StellarXdr.initialize();
        const decoded = StellarXdr.decode("TransactionEnvelope", detail.xdr!);
        if (live) setXdr(parseToLosslessJson(decoded));
      })
      .catch((error) => console.error("Error decoding XDR:", error));
    return () => {
      live = false;
    };
  }, [detail.xdr]);

  useEffect(() => {
    setParamNames(null);
    const address = contract?.address;
    const fn = contract?.execute_fn;
    if (!address || !fn || !StrKey.isValidContract(address)) return;
    let live = true;
    getContractFunctions(address)
      .then((functions) => {
        const match = functions.find((func) => func.name === fn);
        if (live && match)
          setParamNames(
            match.inputs.map(
              (input, index) => input.name || `Arg ${index + 1}`,
            ),
          );
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [contract?.address, contract?.execute_fn]);

  return (
    <div
      className={cx(
        "grid gap-2 border-t py-3 first:border-t-0 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4",
        executed
          ? "-mx-4 rounded-control border-transparent bg-accent-soft px-4"
          : "border-line",
      )}
    >
      <p className="flex items-center gap-2 self-start font-semibold">
        <span
          aria-hidden="true"
          className={`size-2 rounded-full ${DOTS[type]}`}
        />
        If {type}
      </p>
      <div className="flex min-w-0 flex-col gap-2">
        <p>
          {detail.description}
          {executed && (
            <Badge tone="accent" className="ml-2 align-middle">
              Executed outcome
            </Badge>
          )}
        </p>
        {contract?.address?.trim() && (
          <dl className="grid gap-x-4 gap-y-0.5 text-small text-ink-muted sm:grid-cols-[max-content_minmax(0,1fr)]">
            <dt>Contract Address</dt>
            <dd className="mb-1.5 break-all text-ink sm:mb-0">
              <span className="font-mono">{contract.address}</span>{" "}
              <a
                href={getStellarExpertUrl(contract.address, "contract")}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold whitespace-nowrap text-link underline-offset-2 hover:underline"
              >
                View contract
              </a>
            </dd>
            <dt>Function Call</dt>
            <dd className="mb-1.5 font-mono text-ink sm:mb-0">
              {contract.execute_fn?.trim()
                ? `${contract.execute_fn}()`
                : "(Function not selected)"}
            </dd>
            {!!contract.execute_fn?.trim() && !!contract.args?.length && (
              <>
                <dt>Parameters</dt>
                <dd className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 font-mono">
                  {contract.args.map((arg, index) => (
                    <span key={index} className="contents">
                      <span>{paramNames?.[index] ?? `Arg ${index + 1}`}</span>
                      <span className="break-all text-ink">{shown(arg)}</span>
                    </span>
                  ))}
                </dd>
              </>
            )}
          </dl>
        )}
        {detail.xdr && (
          <p className="flex flex-wrap items-center gap-3 text-small text-ink-muted">
            XDR-based execution
            {xdr !== null && (
              <LinkButton onClick={() => setShowXdr(true)}>View XDR</LinkButton>
            )}
          </p>
        )}
      </div>
      {showXdr && (
        <Dialog size="auto" onClose={() => setShowXdr(false)}>
          <div className="max-h-[75vh] overflow-y-auto">
            <JsonView src={xdr} theme="vscode" />
          </div>
        </Dialog>
      )}
    </div>
  );
};
