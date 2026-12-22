import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";

test("Hobby function budget and backward-compatible push alias", async () => {
  const root = new URL("../../", import.meta.url);
  const apiFiles = await fs.readdir(new URL("api/", root));
  assert.ok(apiFiles.filter((name) => name.endsWith(".js")).length <= 12);
  const config = JSON.parse(await fs.readFile(new URL("vercel.json", root), "utf8"));
  assert.deepEqual(config.rewrites.find((rule) => rule.source === "/api/admin-push"), {
    source: "/api/admin-push", destination: "/api/admin-session?action=push",
  });
  const vite = await fs.readFile(new URL("vite.config.js", root), "utf8");
  assert.ok(vite.includes('routePath === "admin-push" ? "admin-session"'));
  assert.ok(vite.includes('if (routePath === "admin-push") req.query.action = "push"'));
});
