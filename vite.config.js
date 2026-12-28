import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import handler from "./api/support.js";
import webhook from "./api/psp-webhook.js";
import chat from "./api/psp-chat.js";
import { Readable } from "node:stream";
export default defineConfig(({ mode }) => {
  if (mode !== "test")
    Object.assign(
      process.env,
      loadEnv(mode, process.cwd(), ["PSP_", "SUPABASE_"]),
    );
  return {
    plugins: [
      react(),
      {
        name: "local-api",
        configureServer(server) {
          server.middlewares.use("/api/psp-chat", async (req, res) => {
            const controller = new AbortController();
            res.on("close", () => controller.abort());
            const request = new Request(
              "http://" + req.headers.host + req.originalUrl,
              {
                method: req.method,
                headers: req.headers,
                signal: controller.signal,
                ...(req.method === "POST" ? { body: req, duplex: "half" } : {}),
              },
            );
            const response = await chat.fetch(request);
            res.writeHead(
              response.status,
              Object.fromEntries(response.headers),
            );
            if (response.body)
              Readable.fromWeb(response.body)
                .on("error", () => res.destroy())
                .pipe(res);
            else res.end();
          });
          server.middlewares.use("/api/psp-webhook", async (req, res) => {
            const chunks = [];
            let size = 0;
            for await (const chunk of req) {
              size += chunk.length;
              if (size > 1024 * 1024) {
                res.writeHead(413);
                return res.end();
              }
              chunks.push(chunk);
            }
            const request = new Request("http://localhost/api/psp-webhook", {
              method: req.method,
              headers: req.headers,
              body: req.method === "POST" ? Buffer.concat(chunks) : undefined,
            });
            const result = await webhook.fetch(request);
            res.writeHead(result.status, Object.fromEntries(result.headers));
            res.end(await result.text());
          });
          server.middlewares.use("/api/support", async (req, res) => {
            if (req.headers["content-type"] === "application/octet-stream") {
              const chunks = [];
              let size = 0;
              for await (const chunk of req) {
                size += chunk.length;
                if (size > 4 * 1024 * 1024) {
                  res.writeHead(413);
                  return res.end();
                }
                chunks.push(chunk);
              }
              req.body = Buffer.concat(chunks);
              return handler(req, res);
            }
            let raw = "";
            for await (const chunk of req) {
              raw += chunk;
              if (raw.length > 20000) {
                res.writeHead(413);
                return res.end();
              }
            }
            try {
              req.body = JSON.parse(raw || "{}");
            } catch {
              res.writeHead(400);
              return res.end();
            }
            await handler(req, res);
          });
        },
      },
    ],
  };
});
