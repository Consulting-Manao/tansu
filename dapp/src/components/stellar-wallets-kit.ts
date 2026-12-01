import { StellarWalletsKit } from "@creit-tech/stellar-wallets-kit/sdk";
import { defaultModules } from "@creit-tech/stellar-wallets-kit/modules/utils";
import { LedgerModule } from "@creit-tech/stellar-wallets-kit/modules/ledger";
import { Networks } from "@creit-tech/stellar-wallets-kit/types";
import type { SwkAppTheme } from "@creit-tech/stellar-wallets-kit/types/components";
import { NidoModule } from "@nidohq/stellar-wallets-kit-module";
import "./connect-wallet-animation";

const network = import.meta.env.PUBLIC_SOROBAN_NETWORK_PASSPHRASE;

// The kit writes this shape as `--swk-*` custom properties on `<html>`. Each
// value is a `var(--ds-*)` reference, not a resolved colour, so the modal
// keeps following the design system's own light/dark switch (`light-dark()`
// in global.css) instead of freezing at init time.
const tansuTheme: SwkAppTheme = {
  "background": "var(--ds-surface)",
  "background-secondary": "var(--ds-sunken)",
  "foreground-strong": "var(--ds-ink)",
  "foreground": "var(--ds-ink)",
  "foreground-secondary": "var(--ds-ink-muted)",
  "primary": "var(--ds-action)",
  "primary-foreground": "var(--ds-on-action)",
  "transparent": "rgba(0, 0, 0, 0)",
  "lighter": "var(--ds-raised)",
  "light": "var(--ds-sunken)",
  "light-gray": "var(--ds-line)",
  "gray": "var(--ds-ink-subtle)",
  "danger": "var(--ds-danger)",
  "border": "var(--ds-line)",
  "shadow": "var(--ds-shadow-float)",
  "border-radius": "var(--radius-panel)",
  "font-family": "var(--font-ui)",
};

StellarWalletsKit.init({
  modules: [
    ...defaultModules(),
    new LedgerModule(),
    // Nido's hosted wallet and relayer run on testnet only.
    ...(network === Networks.TESTNET
      ? [
          new NidoModule({
            base: "https://nido.fyi",
            networkPassphrase: network,
          }),
        ]
      : []),
  ],
  theme: tansuTheme,
});
export { StellarWalletsKit };
