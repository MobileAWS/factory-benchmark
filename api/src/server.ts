import { createServer, type IncomingMessage } from "node:http";
import { pathToFileURL } from "node:url";
import type { Request, Response } from "./http";
import { handleTasks } from "./routes/tasks";
import { handleUsers } from "./routes/users";

function parseBody(raw: string): unknown {
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

function toRequest(req: IncomingMessage, rawBody: string): Request {
  const url = new URL(req.url ?? "/", "http://localhost");
  return {
    method: (req.method ?? "GET").toUpperCase(),
    path: url.pathname,
    query: Object.fromEntries(url.searchParams.entries()),
    body: parseBody(rawBody),
  };
}

function send(res: import("node:http").ServerResponse, response: Response): void {
  const payload = response.body === null ? "" : JSON.stringify(response.body);
  res.writeHead(response.status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

export function createApp() {
  return createServer(async (req, res) => {
    const request = toRequest(req, await readBody(req));
    let response: Response;
    if (request.path === "/health") {
      response = { status: 200, body: { ok: true } };
    } else if (request.path.startsWith("/tasks")) {
      response = handleTasks(request);
    } else if (request.path.startsWith("/users")) {
      response = handleUsers(request);
    } else {
      response = { status: 404, body: { error: "not found" } };
    }
    send(res, response);
  });
}

const entry = process.argv[1]
  ? pathToFileURL(process.argv[1]).href
  : undefined;
if (entry && import.meta.url === entry) {
  const port = Number(process.env.PORT ?? 4000);
  createApp().listen(port, () => {
    console.log(`team task tracker API listening on http://localhost:${port}`);
  });
}