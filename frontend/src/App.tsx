import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { subscribe } from './transports';
import { STEP } from './config';

const stepLabel: Record<1 | 2 | 3, string> = {
  1: 'Step 1 — polling every 2 s',
  2: 'Step 2 — Server-Sent Events',
  3: 'Step 3 — SSE leader election + BroadcastChannel',
};

function App() {
  const [role, setRole] = useState<'leader' | 'follower' | null>(
    STEP === 3 ? 'follower' : null,
  );

  // Step 3 only: step3-leader.ts prepends 👑 to the title when this tab wins.
  // Polling the title is the simplest way to reflect that without changing the
  // Subscribe interface.
  useEffect(() => {
    if (STEP !== 3) return;
    const interval = setInterval(() => {
      setRole(document.title.startsWith('👑') ? 'leader' : 'follower');
    }, 500);
    return () => clearInterval(interval);
  }, []);

  // Start the active transport and show a toast for each incoming notification.
  useEffect(() => {
    return subscribe((n) => toast(n.message));
  }, []);

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 560, margin: '60px auto', padding: '0 16px' }}>
      <h1>🔔 Notification receiver</h1>

      <p>Active transport: <strong>{stepLabel[STEP]}</strong></p>

      {STEP === 3 && role && (
        <p style={{
          display: 'inline-block',
          padding: '4px 12px',
          borderRadius: 6,
          background: role === 'leader' ? '#fef9c3' : '#f0fdf4',
          border: `1px solid ${role === 'leader' ? '#fde047' : '#86efac'}`,
          fontWeight: 600,
        }}>
          {role === 'leader'
            ? '👑 This tab is the LEADER — SSE connection is open here'
            : '🔵 This tab is a FOLLOWER — receiving via BroadcastChannel'}
        </p>
      )}

      <p style={{ color: '#666', marginTop: 24 }}>
        Open the sender at{' '}
        <a href="http://localhost:4000/admin" target="_blank" rel="noreferrer">
          localhost:4000/admin
        </a>{' '}
        and send a notification — it will pop up here as a toast.
      </p>
    </main>
  );
}

export default App;
