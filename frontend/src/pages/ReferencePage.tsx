import { toast } from 'react-toastify';
import { useNotifications } from '../hooks/useNotifications';

type MyNotification = { id: number; message: string; ts: number };

export function ReferencePage() {
  useNotifications<MyNotification>({
    endpoint: '/events',
    lockName: 'sse-leader',
    channelName: 'notifications',
    onNotification: (n) => toast(n.message),
  });

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 560, margin: '60px auto', padding: '0 16px' }}>
      <h1>🔔 Reference page</h1>
      <p>Using <code>useNotifications</code> hook — notifications appear as toasts.</p>
      <p style={{ color: '#666' }}>
        Send one from{' '}
        <a href="http://localhost:4000/admin" target="_blank" rel="noreferrer">
          localhost:4000/admin
        </a>
      </p>
    </main>
  );
}
