/**
 * Browser globals for tests that render components. Import this module before
 * React or any `src` module. The suite runs with `--isolate`, so other test
 * files don't see them.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { ReactNode } from "react";
import type { Root } from "react-dom/client";

GlobalRegistrator.register({ url: "http://localhost/" });
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// Nothing is served here: answer requests at once instead of trying the network.
globalThis.fetch = Object.assign(
  async () => new Response(null, { status: 404 }),
  { preconnect: () => {} }
);

// Browsers mark `finished` as handled when an animation is canceled; happy-dom
// reports it as an unhandled rejection.
const cancelAnimation = Animation.prototype.cancel;
Animation.prototype.cancel = function (this: Animation) {
  this.finished.catch(() => {});
  cancelAnimation.call(this);
};

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");

const mounted: Array<{ root: Root; container: HTMLElement }> = [];

export { act };

/** Render into the page; the returned function renders again in place. */
export async function render(
  node: ReactNode
): Promise<(next: ReactNode) => Promise<void>> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(node));
  return (next) => act(async () => root.render(next));
}

export async function cleanup(): Promise<void> {
  for (const { root, container } of mounted.splice(0)) {
    await act(async () => root.unmount());
    container.remove();
  }
}

/** The button with this accessible name. */
export function getButton(name: string): HTMLButtonElement {
  const button = [...document.querySelectorAll("button")].find(
    (candidate) =>
      candidate.getAttribute("aria-label") === name ||
      candidate.textContent?.trim() === name ||
      candidate.querySelector("img")?.getAttribute("alt") === name
  );
  if (!button) throw new Error(`No button named "${name}"`);
  return button;
}

export async function click(element: HTMLElement): Promise<void> {
  await act(async () => element.click());
}
