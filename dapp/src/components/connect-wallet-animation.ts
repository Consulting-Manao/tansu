/**
 * The Connect Wallet modal (Stellar Wallets Kit) has no open/close callback,
 * so this watches `document.body` for its panel appearing and sets the
 * scale animation's origin (global.css, ".stellar-wallets-kit > section")
 * to wherever the user actually clicked to open it: the Connect button
 * (`[data-connect]`) most of the time, but any element that opens the
 * kit's modal works, since the origin is read from the click itself, not
 * assumed to be one fixed button.
 */

let lastOpenedFrom: { x: number; y: number } | null = null;

function rememberOpenOrigin(event: Event): void {
  const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(
    "[data-connect], [data-swk-trigger]",
  );
  if (!target) return;
  const rect = target.getBoundingClientRect();
  const origin = {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
  lastOpenedFrom = origin;
  // If this click's modal never actually opens (a refreshSupportedWallets
  // failure, for instance), nothing else clears lastOpenedFrom, and the
  // next unrelated modal (profileModal(), opened later with no tracked
  // click of its own) would wrongly fly out of this stale point instead
  // of just scaling in. A modal that hasn't shown up within a click-to-
  // open budget isn't going to.
  setTimeout(() => {
    if (lastOpenedFrom === origin) lastOpenedFrom = null;
  }, 2000);
}

// Capture-phase so this runs before the kit's own click handler opens the
// modal, and before React's synthetic event system re-dispatches anything.
document.addEventListener("click", rememberOpenOrigin, true);

function applyOrigin(panel: HTMLElement): void {
  const origin = lastOpenedFrom;
  lastOpenedFrom = null;
  if (!origin) return;
  // The panel is already laid out in its normal centered spot (it's in the
  // DOM; the animation hasn't started painting yet). --dx/--dy is the
  // vector from the panel's own center to the button's center, so
  // `translate(dx, dy)` moves the panel to sit exactly on the button —
  // the animation then interpolates that back to translate(0, 0).
  const rect = panel.getBoundingClientRect();
  const panelCenterX = rect.left + rect.width / 2;
  const panelCenterY = rect.top + rect.height / 2;
  panel.style.setProperty("--dx", `${origin.x - panelCenterX}px`);
  panel.style.setProperty("--dy", `${origin.y - panelCenterY}px`);
}

const observer = new MutationObserver((mutations) => {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (!(node instanceof HTMLElement)) continue;
      const host = node.matches(".stellar-wallets-kit")
        ? node
        : node.querySelector<HTMLElement>(".stellar-wallets-kit");
      if (!host) continue;
      const panel = host.querySelector<HTMLElement>(":scope > section");
      if (panel) applyOrigin(panel);
    }
  }
});

observer.observe(document.body, { childList: true, subtree: true });
