
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { Buffer } from "node:buffer";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { DEFAULT_PUBLIC_SITE_ORIGIN, normalizePublicSiteOrigin } from "./src/constants/site.js";

const MAX_DEV_API_BODY_BYTES = Math.max(64 * 1024, Number(process.env.MAX_DEV_API_BODY_BYTES) || (4 * 1024 * 1024));

function decorateResponse(res) {
  if (typeof res.status !== "function") {
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
  }

  if (typeof res.json !== "function") {
    res.json = (payload) => {
      if (!res.getHeader("Content-Type")) {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
      }
      res.end(JSON.stringify(payload));
    };
  }

  if (typeof res.send !== "function") {
    res.send = (payload) => {
      if (typeof payload === "string" && !res.getHeader("Content-Type")) {
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
      }
      res.end(payload);
    };
  }

  return res;
}

async function readRawBody(req) {
  if (["GET", "HEAD"].includes(String(req.method || "GET").toUpperCase())) {
    return "";
  }

  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (Buffer.byteLength(body, "utf8") > MAX_DEV_API_BODY_BYTES) {
        const payloadError = new Error("Payload demasiado grande");
        payloadError.code = "PAYLOAD_TOO_LARGE";
        reject(payloadError);
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function localApiPlugin() {
  const apiRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "api");

  return {
    name: "local-api-plugin",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const requestUrl = new URL(req.url || "/", "http://localhost");
        if (!requestUrl.pathname.startsWith("/api/")) {
          next();
          return;
        }

        const routePath = requestUrl.pathname.replace(/^\/api\//, "");
        if (!/^[a-z][a-z0-9-]*$/.test(routePath)) { res.statusCode = 404; res.end(); return; }
        const filePath = path.join(apiRoot, `${routePath === "admin-push" ? "admin-session" : routePath}.js`);

        try {
          await fs.access(filePath);
        } catch {
          next();
          return;
        }

        try {
          const rawBody = await readRawBody(req);
          req.query = Object.fromEntries(requestUrl.searchParams.entries());
          if (routePath === "admin-push") req.query.action = "push";
          req.body = rawBody;

          const moduleUrl = `${pathToFileURL(filePath).href}?dev=${Date.now()}`;
          const routeModule = await import(moduleUrl);
          const handler = routeModule?.default;

          if (typeof handler !== "function") {
            res.statusCode = 500;
            res.end("API handler inválido");
            return;
          }

          decorateResponse(res);
          await handler(req, res);

          if (!res.writableEnded) {
            res.end();
          }
        } catch (error) {
          if (error?.code === "PAYLOAD_TOO_LARGE") {
            res.statusCode = 413;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify({
              ok: false,
              message: "Payload demasiado grande en API local",
            }));
            return;
          }
          server.ssrFixStacktrace(error);
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({
            ok: false,
            message: "Error interno en API local",
            details: error?.message || "unknown-error",
          }));
        }
      });
    },
  };
}

function preloadLocalFontsPlugin() {
  return {
    name: "preload-local-fonts",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(_html, context) {
        const names = Object.keys(context.bundle || {});
        const fonts = [
          names.find((name) => /^assets\/manrope-latin-wght-normal-[^/]+\.woff2$/.test(name)),
          names.find((name) => /^assets\/cormorant-garamond-latin-wght-normal-[^/]+\.woff2$/.test(name)),
        ].filter(Boolean);
        return fonts.map((name) => ({
          tag: "link",
          attrs: { rel: "preload", as: "font", type: "font/woff2", crossorigin: true, href: `/${name}` },
          injectTo: "head",
        }));
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  // Load ALL env vars so the local dev API plugin (serverless function emulation)
  // can read backend secrets (TELEGRAM_BOT_TOKEN, KV_REST_API_TOKEN, etc.).
  // SECURITY: These are injected ONLY into Node's process.env for the dev server
  // middleware. Vite does NOT expose process.env to the client bundle — only
  // variables explicitly defined via `define:` or prefixed with VITE_ are bundled.
  const localEnv = loadEnv(mode, process.cwd(), "");
  Object.entries(localEnv).forEach(([key, value]) => {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  });

  const configuredSiteUrl = process.env.PUBLIC_SITE_URL || process.env.VITE_PUBLIC_SITE_URL || DEFAULT_PUBLIC_SITE_ORIGIN;
  const publicSiteOrigin = normalizePublicSiteOrigin(configuredSiteUrl);
  if (!publicSiteOrigin) throw new Error("PUBLIC_SITE_URL debe ser un origen HTTPS válido, sin rutas, credenciales ni parámetros.");

  return {
    plugins: [react(), localApiPlugin(), preloadLocalFontsPlugin(), {
      name: "public-site-origin",
      transformIndexHtml(html) {
        return html.replaceAll(DEFAULT_PUBLIC_SITE_ORIGIN, publicSiteOrigin);
      },
    }],
    define: { "import.meta.env.VITE_PUBLIC_SITE_URL": JSON.stringify(publicSiteOrigin) },
    resolve: {
      // Keep runtime hooks and icon components on the exact same React instance.
      dedupe: ["react", "react-dom"],
    },
    optimizeDeps: {
      // Prebundle these before the first admin render. Late discovery can otherwise
      // invalidate the dependency graph while an image upload updates the UI.
      include: ["react", "react-dom", "lucide-react", "framer-motion"],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("node_modules/react") || id.includes("node_modules/react-dom")) {
              return "react-vendor";
            }
            if (id.includes("lucide-react")) {
              return "icons";
            }
            return undefined;
          }
        },
      },
    },
  };
});
