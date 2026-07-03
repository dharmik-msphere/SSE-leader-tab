# React Frontend

Receiver UI + the reusable leader-election client for the SSE multi-tab POC.

- `src/lib/notificationClient.ts` — framework-agnostic leader-election client.
- `src/hooks/useNotifications.ts` — React hook wrapping the client.
- `src/App.tsx` — demo page (leader/follower badge + toasts).

For the full architecture, diagrams, and setup, see the [Root README.md](../README.md).
