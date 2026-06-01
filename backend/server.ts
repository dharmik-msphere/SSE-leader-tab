import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { schedule, getSince, addClient, removeClient, dropAllClients } from './notifications.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4000;

const app = express();
app.use(express.json());

// Serve the admin (sender) UI as a static page. /admin is a friendly alias.
app.use(express.static(path.join(__dirname, 'public')));
app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// ---- Sender: schedule notifications -----------------------------------------
app.post('/send', (req: Request, res: Response) => {
  const { message, count, delaySeconds } = req.body ?? {};
  if (typeof message !== 'string' || message.trim() === '') {
    return res.status(400).json({ error: 'message is required' });
  }
  schedule({
    message,
    count: Number(count) || 1,
    delaySeconds: Number(delaySeconds) || 0,
  });
  res.json({ ok: true });
});

// ---- Step 1 transport: polling ----------------------------------------------
app.get('/notifications', (req: Request, res: Response) => {
  const since = Number(req.query.since) || 0;
  res.json(getSince(since));
});

// ---- Step 2/3 transport: Server-Sent Events ---------------------------------
app.get('/events', (req: Request, res: Response) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.write('\n'); // open the stream

  // On reconnect the browser automatically sends Last-Event-ID with the id of
  // the last event it received. Replay anything it missed while disconnected.
  const lastId = Number(req.headers['last-event-id']) || 0;
  if (lastId > 0) {
    for (const n of getSince(lastId)) {
      res.write(`id: ${n.id}\ndata: ${JSON.stringify(n)}\n\n`);
    }
  }

  addClient(res);

  // Heartbeat keeps idle proxies from closing the connection.
  const heartbeat = setInterval(() => res.write(': ping\n\n'), 20_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    removeClient(res);
  });
});

// ---- Dev/test only: forcibly drop all SSE connections ----------------------
app.post('/dev/drop', (_req, res) => {
  dropAllClients();
  res.json({ ok: true, message: 'all SSE clients dropped' });
});

app.listen(PORT, () => {
  console.log(`Backend on http://localhost:${PORT}  (sender at /admin)`);
});
