import type { Subscribe, Notification } from '../types';

// STEP 1 — Polling.
// Ask the backend every 2s for anything newer than the last id we saw.
// Simple and works everywhere, but a notification fired right after a poll
// waits up to one full interval — that lag is exactly what Step 2 (SSE) removes.
export const subscribe: Subscribe = (onNotification) => {
  let lastId = 0;

  const tick = async () => {
    try {
      const res = await fetch(`/notifications?since=${lastId}`);
      const items: Notification[] = await res.json();
      for (const n of items) {
        lastId = Math.max(lastId, n.id);
        onNotification(n);
      }
    } catch {
      // backend not up yet / transient error — just retry next tick
    }
  };

  const interval = setInterval(tick, 2000);
  tick(); // fire immediately so we don't wait 2s for the first poll

  return () => clearInterval(interval);
};
