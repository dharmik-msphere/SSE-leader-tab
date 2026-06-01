# 👑 Multi-Tab Server-Sent Events (SSE) Leader Election POC

A high-performance Proof of Concept (POC) demonstrating how to coordinate real-time backend notifications across multiple browser tabs using **Server-Sent Events (SSE)**, the **Web Locks API**, and **BroadcastChannel**.

## 📌 The Problem

Modern web applications often require real-time push notification streams (e.g., toast alerts, feed updates, or badge counts). Usually, there are three progressive ways to build this:
1. **Short Polling**: Simple, but introduces massive network overhead and up to a several-second lag between server emits and client receives.
2. **Standard SSE (EventSource)**: Low latency, but every browser tab opens a separate persistent connection. Browsers limit parallel connections to the same host (usually **6 connections maximum** on HTTP/1.1), meaning 6 open tabs will lock the user from loading any other resources on your page. It also scales poorly on backend connection pools.
3. **Optimized Multi-Tab SSE (Leader Election)**: Exactly **one tab (the Leader) connects to the server**, while all other tabs (Followers) listen to messages routed locally in the browser sandbox. If the Leader tab is closed, another tab is immediately promoted to Leader and opens a new connection.

This repository implements all three approaches as toggleable "Steps" so you can compare their behaviors directly.

---

## 📂 Repository Structure

The project is structured as a lightweight monorepo containing a TypeScript backend and frontend:

```text
├── backend/
│   ├── server.ts            # Express server (Polling, SSE endpoints & admin view)
│   └── notifications.ts     # In-memory notification scheduler and client registry
├── frontend/
│   ├── src/
│   │   ├── config.ts        # The ONLY file you edit to switch between steps (1, 2, or 3)
│   │   ├── transports/
│   │   │   ├── index.ts         # Dynamic strategy selector for active transport
│   │   │   ├── step1-polling.ts # Polling implementation
│   │   │   ├── step2-sse.ts     # Standard SSE implementation
│   │   │   └── step3-leader.ts  # Leader-Elected SSE + BroadcastChannel
│   │   ├── lib/
│   │   │   └── notificationClient.ts  # Framework-agnostic leader election client
│   │   ├── hooks/
│   │   │   └── useNotifications.ts    # React hook wrapping notificationClient
│   │   ├── pages/
│   │   │   └── ReferencePage.tsx      # Live demo of the useNotifications hook
│   │   └── App.tsx          # Main React Application UI
└── README.md                # This document
```

---

## 🚀 How to Run the POC

### 1. Start the Backend
Open a terminal in the root directory:
```bash
cd backend
npm install
npm run dev
```
* **API Server**: http://localhost:4000
* **Admin / Sender Dashboard**: http://localhost:4000/admin (Use this interface to trigger and schedule test notifications!)

### 2. Start the Frontend
Open a new terminal window:
```bash
cd frontend
npm install
npm run dev
```
* **Receiver**: http://localhost:5173/
* **Hook reference demo**: http://localhost:5173/reference

---

## ⚙️ How to Switch Between Transports

To change which architecture the frontend uses, open `frontend/src/config.ts` and modify the `STEP` constant:

```typescript
// frontend/src/config.ts
//   1 = Polling   2 = Standard SSE   3 = Leader Election + BroadcastChannel
export const STEP: 1 | 2 | 3 = 3;
```
Vite's Hot Module Replacement (HMR) will automatically restart the subscription without needing to reload the browser tabs!

---

## 🔬 Deep-Dive: How Each Step Works

### 🏃 Step 1: Short Polling

The app schedules a recurring timer (`setInterval`) that hits the backend `/notifications?since=lastSeenId` endpoint every 2 seconds.

#### The Flow:
```mermaid
sequenceDiagram
    autonumber
    participant Server as Backend Server (/notifications)
    box Browser (Same Origin)
        participant TabA as Tab A
        participant TabB as Tab B
    end

    rect rgb(245, 245, 245)
        Note over TabA, Server: Periodic Interval Fires (2s)
        TabA->>Server: GET /notifications?since=0
        Server-->>TabA: Array of new notifications (ids: [1, 2])
        Note over TabA: Render Toast [1, 2]
    end

    rect rgb(250, 240, 245)
        Note over Server: Server triggers notification #3
    end

    rect rgb(245, 245, 245)
        Note over TabB, Server: Periodic Interval Fires (2s)
        TabB->>Server: GET /notifications?since=0
        Server-->>TabB: Array of new notifications (ids: [1, 2, 3])
        Note over TabB: Render Toast [1, 2, 3]
        
        Note over TabA, Server: Periodic Interval Fires (2s)
        TabA->>Server: GET /notifications?since=2
        Server-->>TabA: Array of new notifications (ids: [3])
        Note over TabA: Render Toast [3]
    end
```

* **Pros**: Incredibly robust, simple, works on legacy networks, requires zero persistent connections.
* **Cons**: Fails real-time requirements (up to 2s lag), heavy HTTP request polling traffic on your servers.

---

### 📡 Step 2: Standard Server-Sent Events (SSE)

Every tab instantiates its own `EventSource("/events")`. The server maintains a persistent socket to every tab and streams event frames in the `text/event-stream` format.

#### The Flow:
```mermaid
sequenceDiagram
    autonumber
    participant Server as Backend Server (/events)
    box Browser (Same Origin)
        participant TabA as Tab A
        participant TabB as Tab B
    end

    TabA->>Server: HTTP EventSource("/events") (Connection 1)
    TabB->>Server: HTTP EventSource("/events") (Connection 2)
    Note over Server: Server keeps BOTH persistent connections open

    rect rgb(240, 248, 255)
        Note over Server: Notification #4 fired
        Server-->>TabA: Stream Frame (id: 4, data: {...})
        Note over TabA: Render Toast [4]
        Server-->>TabB: Stream Frame (id: 4, data: {...})
        Note over TabB: Render Toast [4]
    end
```

* **Pros**: Sub-millisecond latency; automatic browser reconnection with `Last-Event-ID` replaying missed messages.
* **Cons**: Wasteful connection usage. If a user opens 10 tabs, 10 open connections exist on the backend. This quickly hits the **6-connection limit per domain** on standard HTTP/1.1.

---

### 👑 Step 3: Leader-Elected SSE + BroadcastChannel (The Ultimate Solution)

This implementation dynamically coordinates all open tabs using the browser's native **Web Locks API** and **BroadcastChannel**. Exactly **one** tab acts as the "Leader" and holds the SSE network link. It then acts as a local relay, fanning out all messages to other tabs.

#### Detailed System Architecture:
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

    Note over TabA, TabB: 1. Setup Listeners
    TabA->>BC: Instantiate receiveBc ("notifications")
    TabB->>BC: Instantiate receiveBc ("notifications")
    
    Note over TabA, TabB: 2. Leader Election Race
    TabA->>Lock: Request "sse-leader" lock
    TabB->>Lock: Request "sse-leader" lock (queued)
    Lock-->>TabA: Lock GRANTED
    Note over TabA: Tab A becomes the Active Leader
    Note over TabB: Tab B stands by in the browser queue...

    rect rgb(240, 248, 255)
        Note over TabA: 3. Leader Establishes EventStream
        TabA->>TabA: Update document.title ("👑 SSE App")
        TabA->>Server: Opens SSE EventSource("/events")
        TabA->>BC: Instantiate sendBc ("notifications")
    end

    rect rgb(250, 240, 230)
        Note over Server, TabA: 4. Local Event Distribution (Fan-Out)
        Server-->>TabA: SSE event received (evt.data)
        TabA->>BC: sendBc.postMessage(notification)
        BC-->>TabA: receiveBc.onmessage fires -> triggers Toast
        BC-->>TabB: receiveBc.onmessage fires -> triggers Toast
    end

    rect rgb(245, 245, 245)
        Note over TabA: 5. Transparent Failover (Tab A Closes)
        TabA->>Lock: Lock released automatically by browser
        Lock-->>TabB: Lock GRANTED to Tab B
        Note over TabB: Tab B promoted to Leader
        TabB->>TabB: Update document.title ("👑 SSE App")
        TabB->>Server: Opens SSE EventSource("/events")
        TabB->>BC: Instantiate sendBc ("notifications")
    end
```

#### Under the Hood: Key Technical Tricks Explained

1. **The Never-Resolving Promise Lock Pattern**:
   The Web Locks API (`navigator.locks.request`) only holds a lock for the lifetime of its callback promise. To hold the lock indefinitely, we request the lock and return a custom pending Promise, saving its `resolve` trigger in a local closure variable `releaseLock`:
   ```typescript
   navigator.locks.request("sse-leader", { signal: lockAbort.signal }, () =>
     new Promise<void>((resolve) => {
       releaseLock = resolve; // Save trigger to resolve later
       // Initialize EventSource connections here...
     })
   )
   ```
   If the tab closes or unmounts, the promise drops and the lock automatically goes to the next tab in line.

2. **No Double-Fire Architecture**:
   In the BroadcastChannel API specification, posting a message to a channel does not trigger the callback on the **sending instance**, but it *does* trigger on other instances of the same channel inside the same page.
   By instantiating a separate channel `sendBc` on the Leader to transmit notifications, and having all tabs listen on a shared `receiveBc` instance, the Leader tab naturally triggers its own listener exactly like the Follower tabs. This allows unified UI event handling and completely avoids double-triggering.

3. **Graceful Tab Unmounting**:
   The subscription returns a highly structured cleanup closure:
   ```typescript
   return () => {
     lockAbort.abort();      // Cancel lock request if still queued
     releaseLock?.();        // Release the lock if we hold it
     sseConnection?.close(); // Terminate SSE connection
     sendBc?.close();        // Terminate broadcast channels
     receiveBc.close();
     document.title = originalTitle; // Restore window title
   };
   ```
   This matches React's standard `useEffect` clean-up signature perfectly, avoiding memory and connection leaks during Hot Module Replacement (HMR) or navigation.

---

## 🪝 useNotifications Hook

The leader election logic from `step3-leader.ts` is extracted into two reusable files you can copy into any service:

- **`src/lib/notificationClient.ts`** — framework-agnostic core (no React imports, works in Angular/Vue/vanilla too)
- **`src/hooks/useNotifications.ts`** — React hook wrapping the core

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
  });
}
```

A live demo of the hook is at **http://localhost:5173/reference**.

> **Important:** use a unique `lockName` + `channelName` per notification stream. Two streams on the same origin with the same names will share a leader unintentionally.

---

## 🛠️ Requirements & Browser Compatibility

This leader-election architecture leverages standard web platform APIs supported natively in all modern evergreen browsers (Chrome, Firefox, Safari, Edge):
* **EventSource (Server-Sent Events)**: Supported since 2011.
* **BroadcastChannel API**: Supported since Chrome 54, Firefox 38, Safari 15.4.
* **Web Locks API (`navigator.locks`)**: Supported since Chrome 69, Firefox 96, Safari 15.4.
