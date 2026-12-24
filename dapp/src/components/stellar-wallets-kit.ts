import { StellarWalletsKit } from "@creit-tech/stellar-wallets-kit/sdk";
import { defaultModules } from "@creit-tech/stellar-wallets-kit/modules/utils";
import { LedgerModule } from "@creit-tech/stellar-wallets-kit/modules/ledger";
import {
  Networks,
  type SwkAppTheme,
} from "@creit-tech/stellar-wallets-kit/types";
import { NidoModule } from "@nidohq/stellar-wallets-kit-module";

// No wallet inside another site's frame, where a click can be stolen. Netlify's
// headers refuse the frame itself; the copy on IPFS has no headers. Connecting
// and signing both load this file.
if (window.top !== window)
  throw new Error("Open Tansu in its own tab to use a wallet.");

const network = import.meta.env.PUBLIC_SOROBAN_NETWORK_PASSPHRASE;

// The kit writes these as `--swk-*` properties on <html>. Each refers to a
// token rather than a colour, so the picker follows the light/dark switch.
const tansuTheme: SwkAppTheme = {
  background: "var(--ds-surface)",
  "background-secondary": "var(--ds-sunken)",
  "foreground-strong": "var(--ds-ink)",
  foreground: "var(--ds-ink)",
  "foreground-secondary": "var(--ds-ink-muted)",
  primary: "var(--ds-action)",
  "primary-foreground": "var(--ds-on-action)",
  transparent: "transparent",
  lighter: "var(--ds-raised)",
  light: "var(--ds-sunken)",
  "light-gray": "var(--ds-line)",
  gray: "var(--ds-ink-subtle)",
  danger: "var(--ds-danger)",
  border: "var(--ds-line)",
  shadow: "var(--ds-shadow-float)",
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
