import { createServer, type Server } from "node:http";
import { Readable } from "node:stream";

/**
 * Minimal Node HTTP → fetch-handler bridge for Hono (DECISIONS D7 —
 * @hono/node-server is not on the approved dependency list).
 */
export function serve(
  fetchHandler: (req: Request) => Response | Promise<Response>,
  port: number,
): Server {
  const server = createServer(async (req, res) => {
    try {
      const url = `http://${req.headers.host ?? "localhost"}${req.url ?? "/"}`;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === "string") headers.set(k, v);
        else if (Array.isArray(v)) headers.set(k, v.join(", "));
      }
      const hasBody = req.method !== "GET" && req.method !== "HEAD";
      const request = new Request(url, {
        method: req.method,
        headers,
        body: hasBody ? (Readable.toWeb(req) as ReadableStream) : undefined,
        // Node requires duplex for streamed request bodies; not in lib DOM types yet
        duplex: "half",
      } as RequestInit);
      const response = await fetchHandler(request);
      res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
      if (response.body) {
        for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
          res.write(chunk);
        }
      }
      res.end();
    } catch (err) {
      console.error(err);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
  server.listen(port);
  return server;
}
