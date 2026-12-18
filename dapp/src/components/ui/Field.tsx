import cx from "classnames";
import type { ReactNode } from "react";

export interface FieldText {
  /** The visible label; without one, give the control an aria-label. */
  label?: ReactNode;
  /** Help under the control; an error takes its place. */
  hint?: ReactNode;
  error?: ReactNode;
}

/** The ids and states a control needs to be tied to its label and hint. */
export const describe = (id: string, { hint, error }: FieldText) => ({
  id,
  "aria-invalid": error ? true : undefined,
  "aria-describedby": error || hint ? `${id}-hint` : undefined,
});

interface FieldProps extends FieldText {
  id: string;
  children: ReactNode;
}

/** A label, its control and a hint under it; an error floats below, so it moves nothing. */
export function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div className="relative flex min-w-0 flex-col gap-2">
      {label && (
        <label htmlFor={id} className="text-ui font-semibold text-ink">
          {label}
        </label>
      )}
      {children}
      {(error || hint) && (
        <p
          id={`${id}-hint`}
          className={cx(
            "text-small",
            error
              ? "absolute inset-x-0 top-full mt-1 text-danger"
              : "text-ink-muted",
          )}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
