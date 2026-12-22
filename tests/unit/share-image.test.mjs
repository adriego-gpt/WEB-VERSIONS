import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs/promises";

const root = new URL("../../", import.meta.url);

test("the default social share image exists and is light enough for messaging previews", async () => {
  const html = await fs.readFile(new URL("index.html", root), "utf8");
  const file = html.match(/property="og:image" content="https:\/\/www\.adriego\.shop\/([^"]+)"/)?.[1];
  assert.ok(file);
  const { size } = await fs.stat(new URL(`public/${file}`, root));
  assert.ok(size > 0 && size < 600 * 1024);
});
