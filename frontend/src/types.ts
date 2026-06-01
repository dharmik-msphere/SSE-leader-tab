export type Notification = {
  id: number;
  message: string;
  ts: number;
};

/**
 * The one contract every transport (Step 1 / 2 / 3) implements.
 * Given a callback to run per incoming notification, set up delivery and
 * return a cleanup function that tears it all down.
 */
export type Subscribe = (onNotification: (n: Notification) => void) => () => void;
