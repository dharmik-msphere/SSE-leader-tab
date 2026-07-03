# 👑 Multi-Tab SSE with Leader Election + BroadcastChannel

Deliver real-time server push notifications to **every open browser tab** while
keeping exactly **one** network connection open per browser — using **Server-Sent
Events (SSE)**, the **Web Locks API**, and **BroadcastChannel**.

## 📌 The Problem

Modern apps need real-time push streams (toasts, feed updates, badge counts). The
naive approach — every tab opens its own `EventSource` — breaks down fast:

- Browsers cap parallel connections to the same host at **~6 on HTTP/1.1**. Six
  open tabs exhaust that budget and block the page from loading anything else.
- Every tab is a persistent connection on your backend, wasting connection-pool
  capacity for identical data.

**The fix: leader election.** Exactly one tab (the **Leader**) opens the SSE
connection. It relays each message to all other tabs (**Followers**) locally via
`BroadcastChannel`. If the Leader tab closes, another tab is instantly promoted
and opens a fresh connection — transparently.

---

## 📂 Repository Structure

```text
├── backend/
│   ├── server.ts            # Express: /events (SSE), /send + /admin (sender)
│   ├── notifications.ts     # In-memory notification scheduler & client registry
│   └── public/admin.html    # Sender dashboard to trigger test notifications
├── frontend/
│   └── src/
│       ├── lib/
│       │   └── notificationClient.ts  # Framework-agnostic leader-election client
│       ├── hooks/
│       │   └── useNotifications.ts     # React hook wrapping the client
│       └── App.tsx           # Demo page (leader/follower badge + toasts)
└── README.md
```

The two files under `lib/` and `hooks/` are the reusable artifact — copy them into
any service. `App.tsx` is just a live demo of the hook.

---

## 🚀 How to Run

### 1. Start the Backend
```bash
cd backend
npm install
npm run dev
```
- **API Server**: http://localhost:4000
- **Admin / Sender Dashboard**: http://localhost:4000/admin — trigger & schedule test notifications here.

### 2. Start the Frontend
```bash
cd frontend
npm install
npm run dev
```
- **Receiver**: http://localhost:5173/

### 3. See it work
Open the receiver in **several tabs**. Exactly one shows the 👑 **LEADER** badge;
the rest are 🔵 **FOLLOWERS**. Send a notification from `/admin` — it toasts in
*every* tab. Close the leader tab and watch another get promoted automatically.

---

## 🪝 Using the client in your own project

**`src/lib/notificationClient.ts`** is framework-agnostic (no React imports —
works in Angular/Vue/vanilla too). **`src/hooks/useNotifications.ts`** is the
React wrapper.

```tsx
import { useNotifications } from '@/hooks/useNotifications';
import { toast } from 'react-toastify';

type MyNotification = { id: number; message: string; ts: number };

function App() {
  useNotifications<MyNotification>({
    endpoint: '/events',
    lockName: 'my-service-leader',   // unique per notification stream
    channelName: 'my-service-notifs',
    onNotification: (n) => toast(n.message),
    onLeader: () => console.log('this tab owns the SSE connection'),
  });
}
```

Vanilla / non-React:
```ts
import { createNotificationClient } from './lib/notificationClient';

const stop = createNotificationClient({
  endpoint: '/events',
  onNotification: (n) => console.log(n),
});
// later: stop();
```

> **Important:** use a unique `lockName` + `channelName` per notification stream.
> Two streams on the same origin sharing those names will share a leader
> unintentionally.

---

## 🔬 How It Works

```mermaid
sequenceDiagram
    autonumber
    participant Server as SSE Server (/events)
    box Browser Sandbox (Same Origin)
        participant TabA as Tab A (Leader)
        participant TabB as Tab B (Follower)
        participant BC as BroadcastChannel ("notifications")
        participant Lock as Web Lock ("sse-leader")
    end

    Note over TabA, TabB: 1. Every tab listens on the shared receive channel
    TabA->>BC: new BroadcastChannel("notifications")
    TabB->>BC: new BroadcastChannel("notifications")

    Note over TabA, TabB: 2. All tabs race for the lock
    TabA->>Lock: request "sse-leader"
    TabB->>Lock: request "sse-leader" (queued)
    Lock-->>TabA: GRANTED — Tab A is Leader
    Note over TabB: Tab B waits in the browser queue…

    rect rgb(240, 248, 255)
        Note over TabA: 3. Leader opens the ONE connection
        TabA->>Server: EventSource("/events")
        TabA->>BC: new BroadcastChannel("notifications")  (send channel)
    end

    rect rgb(250, 240, 230)
        Note over Server, TabA: 4. Fan-out to every tab
        Server-->>TabA: SSE event
        TabA->>BC: sendBc.postMessage(notification)
        BC-->>TabA: onmessage → toast
        BC-->>TabB: onmessage → toast
    end

    rect rgb(245, 245, 245)
        Note over TabA: 5. Transparent failover (Leader closes)
        TabA->>Lock: lock auto-released by browser
        Lock-->>TabB: GRANTED — Tab B promoted
        TabB->>Server: EventSource("/events")
    end
```

### Key techniques

1. **Never-resolving promise lock.** `navigator.locks.request` holds a lock only
   for the lifetime of its callback promise. To hold it indefinitely, the winner
   returns a `Promise` that never resolves and stashes its `resolve` as
   `releaseLock`. When the tab closes (or the client is cleaned up), the promise
   drops and the lock automatically passes to the next queued tab.

2. **No double-fire.** A `BroadcastChannel` does **not** fire `onmessage` on the
   *sending instance*. The leader posts on a separate `sendBc` instance while all
   tabs (leader included) listen on a shared `receiveBc`. So the leader gets its
   own notification through the exact same path as followers — one unified handler,
   no duplicated toasts.

3. **Graceful cleanup.** The client returns a cleanup function that aborts the
   lock request if still queued, releases the lock if held, and closes the SSE
   connection and both channels — matching React's `useEffect` cleanup signature
   so nothing leaks across HMR or unmount.

---

## 🛠️ Browser Compatibility

Standard web-platform APIs, supported in all modern evergreen browsers:
- **EventSource (SSE)** — since 2011.
- **BroadcastChannel** — Chrome 54, Firefox 38, Safari 15.4.
- **Web Locks API (`navigator.locks`)** — Chrome 69, Firefox 96, Safari 15.4.
