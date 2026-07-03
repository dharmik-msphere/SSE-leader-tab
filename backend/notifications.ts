import type { Response } from 'express';

export type Notification = {
  id: number;
  message: string;
  ts: number;
};

export type SendRequest = {
  message: string;
  count?: number;
  delaySeconds?: number;
};

// ---- In-memory state (no DB needed for a POC) --------------------------------

// Every notification ever fired, kept so a reconnecting SSE client can replay
// what it missed while disconnected (see getSince()).
const queue: Notification[] = [];

// Live SSE connections — in practice one per browser (only the leader tab connects).
const clients = new Set<Response>();

// Monotonic id so the frontend can dedupe and track "what have I already seen".
let nextId = 1;

// ---- The "bus": emit() records and streams a notification --------------------

/**
 * Record a notification and push it to every connected SSE client instantly.
 * The queue also lets a reconnecting client replay missed events via getSince().
 */
function emit(message: string): Notification {
  const notification: Notification = { id: nextId++, message, ts: Date.now() };
  queue.push(notification);

  // id: tells the browser which event to report as Last-Event-ID on reconnect.
  const frame = `id: ${notification.id}\ndata: ${JSON.stringify(notification)}\n\n`;
  for (const res of clients) {
    res.write(frame);
  }

  return notification;
}

/**
 * Fire `count` notifications, one every `delaySeconds`.
 * delaySeconds <= 0 fires them all immediately (back to back).
 */
export function schedule({ message, count = 1, delaySeconds = 0 }: SendRequest): void {
  let fired = 0;

  const fireOne = () => {
    emit(count > 1 ? `${message} (${fired + 1}/${count})` : message);
    fired++;
  };

  if (delaySeconds <= 0) {
    for (let i = 0; i < count; i++) fireOne();
    return;
  }

  fireOne(); // fire the first one right away, then space out the rest
  if (count > 1) {
    const interval = setInterval(() => {
      fireOne();
      if (fired >= count) clearInterval(interval);
    }, delaySeconds * 1000);
  }
}

/** SSE reconnect replay: everything newer than the client's last-seen id. */
export function getSince(lastId: number): Notification[] {
  return queue.filter((n) => n.id > lastId);
}

/** SSE: register / unregister a live connection. */
export function addClient(res: Response): void {
  clients.add(res);
}

export function removeClient(res: Response): void {
  clients.delete(res);
}

/** Dev/test only: forcibly close every SSE connection while keeping the queue. */
export function dropAllClients(): void {
  for (const res of clients) res.end();
  clients.clear();
}
