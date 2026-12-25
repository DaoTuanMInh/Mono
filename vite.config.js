import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import handler from "./api/support.js";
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
          server.middlewares.use("/api/support", async (req, res) => {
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
