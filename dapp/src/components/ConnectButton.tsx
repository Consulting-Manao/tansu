import { useStore } from "@nanostores/react";
import { useEffect } from "react";
import { Button, ButtonLink } from "components/ui";
import { connect, followWallet } from "@service/walletService";
import { memberUrl } from "utils/urls";
import { connectedPublicKey, walletInitialized } from "utils/store";

/** Connect a wallet, or go to the connected member's page. */
const ConnectButton = () => {
  const address = useStore(connectedPublicKey);
  const isReady = useStore(walletInitialized);

  useEffect(() => {
    void followWallet();
  }, []);

  if (address) {
    return (
      <ButtonLink
        href={memberUrl(address)}
        aria-label="Open user profile"
        title={address}
      >
        Profile
      </ButtonLink>
    );
  }
  return (
    <Button
      data-connect
      disabled={!isReady}
      onClick={(event) => {
        // Where the wallet picker grows from (global.css).
        const root = document.documentElement;
        const button = event.currentTarget.getBoundingClientRect();
        const x = button.x + button.width / 2 - root.clientWidth / 2;
        const y = button.y + button.height / 2 - root.clientHeight / 2;
        root.style.setProperty("--wallet-x", `${x}px`);
        root.style.setProperty("--wallet-y", `${y}px`);
        connect()
          // Closing the wallet picker is not an error.
          .catch(() => {})
          .finally(() => {
            root.style.removeProperty("--wallet-x");
            root.style.removeProperty("--wallet-y");
          });
      }}
      aria-label="Connect wallet to start using Tansu"
    >
      Connect
    </Button>
  );
};

export default ConnectButton;
