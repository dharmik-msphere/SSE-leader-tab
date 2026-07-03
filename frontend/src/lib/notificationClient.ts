/**
 * Framework-agnostic SSE leader election client.
 * Works in React, Angular, Vue, or plain JS — no framework imports.
 *
 * Copy this file into any project. For React, use the useNotifications hook
 * instead of calling this directly.
 */

export type NotificationClientConfig<T> = {
  /** SSE endpoint. Relative ('/events') or absolute ('https://api.example.com/events'). */
  endpoint: string;

  /**
   * Web Lock name. All tabs compete for this lock — the winner opens SSE.
   * Use a unique name per notification stream so two streams on the same
   * origin don't share a leader accidentally.
   * Default: 'sse-leader'
   */
  lockName?: string;

  /**
   * BroadcastChannel name. Leader fans notifications out on this channel;
   * all tabs (including the leader) receive via it.
   * Must be unique per stream for the same reason as lockName.
   * Default: 'notifications'
   */
  channelName?: string;

  /** Called once per notification on every tab — leader and followers alike. */
  onNotification: (notification: T) => void;

  /**
   * Optional. Fired on the tab that wins the election, at the moment it becomes
   * the leader and opens the single SSE connection. Useful for UI that shows
   * which tab owns the connection. Followers never fire this.
   */
  onLeader?: () => void;
};

/**
 * Starts the leader election and returns a cleanup function.
 * Call cleanup on component unmount / service destroy.
 *
 * Example (vanilla JS):
 *   const stop = createNotificationClient({
 *     endpoint: '/events',
 *     onNotification: (n) => console.log(n),
 *   });
 *   // later:
 *   stop();
 */
export function createNotificationClient<T>(
  config: NotificationClientConfig<T>,
): () => void {
  const {
    endpoint,
    lockName = 'sse-leader',
    channelName = 'notifications',
    onNotification,
    onLeader,
  } = config;

  // All tabs listen here — leader gets its own notifications through this
  // channel too, keeping the delivery path identical for every tab.
  const receiveBc = new BroadcastChannel(channelName);
  receiveBc.onmessage = (e: MessageEvent) => {
    onNotification(e.data as T);
  };

  // Only set on the tab that wins the election.
  let sseConnection: EventSource | null = null;
  let sendBc: BroadcastChannel | null = null;
  let releaseLock: (() => void) | null = null;
  const lockAbort = new AbortController();

  navigator.locks
    .request(lockName, { signal: lockAbort.signal }, () =>
      new Promise<void>((resolve) => {
        releaseLock = resolve;

        // This tab won the election — it's now the leader.
        onLeader?.();

        // Fresh channel — guaranteed open, never the one closed by a prior
        // React Strict Mode cleanup cycle.
        sendBc = new BroadcastChannel(channelName);

        sseConnection = new EventSource(endpoint);
        sseConnection.onmessage = (evt: MessageEvent) => {
          const notification = JSON.parse(evt.data as string) as T;
          sendBc!.postMessage(notification); // fans out to all tabs via receiveBc
        };
        sseConnection.onerror = () =>
          console.warn(`[notification-client] SSE error on "${endpoint}" — will auto-reconnect`);
      }),
    )
    .catch(() => {}); // AbortError on cleanup — expected, safe to ignore

  return () => {
    lockAbort.abort();   // cancel if still waiting for the lock
    releaseLock?.();     // release if we already won (next tab takes over)
    sseConnection?.close();
    sendBc?.close();
    receiveBc.close();
  };
}
