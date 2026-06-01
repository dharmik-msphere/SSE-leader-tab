import type { Subscribe, Notification } from "../types";

export const subscribe: Subscribe = (onNotification) => {
  // ── Every tab (leader + followers) listens here for notifications ──────────
  const receiveBc = new BroadcastChannel("notifications");
  receiveBc.onmessage = (e: MessageEvent) => {
    onNotification(e.data as Notification);
  };

  // ── These are only set on the tab that WINS the leader election ────────────
  let sseConnection: EventSource | null = null;
  let sendBc: BroadcastChannel | null = null;
  let releaseLock: (() => void) | null = null;

  const lockAbort = new AbortController();
  const originalTitle = document.title;

  // All tabs race for this lock. The winner holds it forever (via a
  // never-resolving Promise). When the winner tab closes, the browser
  // releases the lock automatically and the next tab wins.
  navigator.locks
    .request("sse-leader", { signal: lockAbort.signal }, () =>
      new Promise<void>((resolve) => {
        releaseLock = resolve;

        // Signal to App.tsx that this tab is the leader.
        document.title = `👑 ${originalTitle}`;

        // Only the leader opens an SSE connection — one connection total
        // across all tabs, regardless of how many tabs are open.
        sseConnection = new EventSource("/events");

        // A fresh send channel guaranteed to be open.
        // BroadcastChannel skips the sending *instance*, not the sending tab —
        // so receiveBc above will still fire on this tab, giving the leader
        // its toast via the same path as followers (no double-fire).
        sendBc = new BroadcastChannel("notifications");

        sseConnection.onmessage = (evt: MessageEvent) => {
          const n: Notification = JSON.parse(evt.data as string);
          sendBc!.postMessage(n); // fan out to every tab including this one
        };

        sseConnection.onerror = () =>
          console.warn("[leader] SSE error — will auto-reconnect");
      })
    )
    .catch(() => {}); // AbortError fired on cleanup — safe to ignore

  return () => {
    lockAbort.abort();    // cancel if still waiting for the lock
    releaseLock?.();      // release if we already won
    sseConnection?.close();
    sendBc?.close();
    receiveBc.close();
    document.title = originalTitle;
  };
};
