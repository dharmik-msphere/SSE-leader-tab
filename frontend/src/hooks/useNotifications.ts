import { useEffect, useState } from 'react';
import { createNotificationClient, type NotificationClientConfig } from '../lib/notificationClient';

type UseNotificationsConfig<T> = Omit<NotificationClientConfig<T>, 'onNotification'> & {
  /**
   * Optional side-effect per notification (e.g. show a toast).
   * Runs in addition to collecting notifications into the returned array.
   */
  onNotification?: (notification: T) => void;
};

/**
 * React hook that starts SSE leader election on mount and tears it down on
 * unmount. Returns all received notifications as an array (newest last).
 *
 * Basic usage — just toasts, no array needed:
 *   useNotifications<MyNotif>({
 *     endpoint: '/events',
 *     lockName: 'my-service-leader',
 *     channelName: 'my-service-notifs',
 *     onNotification: (n) => toast(n.message),
 *   });
 *
 * With history array:
 *   const items = useNotifications<MyNotif>({ endpoint: '/events' });
 *   return items.map(n => <li key={n.id}>{n.message}</li>);
 */
export function useNotifications<T>(config: UseNotificationsConfig<T>): T[] {
  const [notifications, setNotifications] = useState<T[]>([]);

  useEffect(() => {
    const cleanup = createNotificationClient<T>({
      ...config,
      onNotification: (n: T) => {
        setNotifications((prev: T[]) => [...prev, n]);
        config.onNotification?.(n);
      },
    });
    return cleanup;
    // Config values are expected to be stable (defined outside the component).
    // Re-creating the client on every render would break the leader election.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return notifications;
}
