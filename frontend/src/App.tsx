import { useRef, useState } from "react";
import { toast } from "react-toastify";
import { useNotifications } from "./hooks/useNotifications";

type Notification = { id: number; message: string; ts: number };

function App() {
  const [isLeader, setIsLeader] = useState(false);
  const baseTitle = useRef(document.title);

  // Starts the leader election on mount. Exactly one tab wins the "sse-leader"
  // lock, opens the single SSE connection, and fans messages out to every tab
  // over the "notifications" BroadcastChannel.
  useNotifications<Notification>({
    endpoint: "/events",
    lockName: "sse-leader",
    channelName: "notifications",
    onNotification: (n) => toast(n.message),
    onLeader: () => {
      setIsLeader(true);
      document.title = `👑 ${baseTitle.current}`;
    },
  });

  return (
    <main
      style={{
        fontFamily: "system-ui, sans-serif",
        maxWidth: 560,
        margin: "60px auto",
        padding: "0 16px",
      }}
    >
      <h1>🔔 Notification receiver</h1>

      <p>
        Transport: <strong>SSE leader election + BroadcastChannel</strong>
      </p>

      <p
        style={{
          display: "inline-block",
          padding: "4px 12px",
          borderRadius: 6,
          background: isLeader ? "#fef9c3" : "#f0fdf4",
          border: `1px solid ${isLeader ? "#fde047" : "#86efac"}`,
          fontWeight: 600,
        }}
      >
        {isLeader
          ? "👑 This tab is the LEADER — SSE connection is open here"
          : "🔵 This tab is a FOLLOWER — receiving via BroadcastChannel"}
      </p>

      <p style={{ color: "#666", marginTop: 24 }}>
        Open several tabs — only one becomes the leader. Then send a
        notification from{" "}
        <a href="http://localhost:4000/admin" target="_blank" rel="noreferrer">
          localhost:4000/admin
        </a>{" "}
        and watch it pop up as a toast in <em>every</em> tab. Close the leader
        tab and another is promoted automatically.
      </p>
    </main>
  );
}

export default App;
