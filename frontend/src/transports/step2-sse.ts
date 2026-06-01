import type { Subscribe, Notification } from '../types';

// STEP 2 — Server-Sent Events.
//
// How it works:
//   - EventSource opens a long-lived HTTP connection to /events.
//   - The server pushes each notification as a text/event-stream frame:
//       id: 3
//       data: {"id":3,"message":"hello","ts":1234567890}
//   - The browser records the last seen `id:` internally.
//   - If the connection drops, EventSource automatically reconnects and sends
//       Last-Event-ID: 3
//     The backend reads that header and replays any missed notifications.
//   - Tab switching does NOT close the connection — SSE is transport-level,
//     not visibility-level, so notifications keep arriving in the background.
export const subscribe: Subscribe = (onNotification) => {
  const es = new EventSource('/events');

  es.onmessage = (e: MessageEvent) => {
    const n: Notification = JSON.parse(e.data as string);
    onNotification(n);
  };

  es.onerror = () => {
    // EventSource handles reconnect automatically — no action needed here.
    console.warn('[SSE] connection error — browser will reconnect automatically');
  };

  return () => es.close();
};
