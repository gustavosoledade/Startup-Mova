import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { test } from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));

test("build local inclui o shell e mantém a rota de compartilhamento fora dos arquivos públicos", async () => {
  const env = { ...process.env };
  for (const name of ["MOVA_SUPABASE_URL", "MOVA_SUPABASE_PUBLISHABLE_KEY", "MOVA_GOOGLE_MAPS_KEY"]) delete env[name];
  const build = () => execFileSync(process.execPath, ["scripts/build.mjs", "local"], { cwd: root, env, encoding: "utf8" }).trim();
  const release = build();
  const output = join(release, "public");
  const workerSource = await readFile(join(output, "service-worker.js"), "utf8");
  assert.equal(workerSource, await readFile(join(build(), "public", "service-worker.js"), "utf8"));
  assert.equal(await readFile(join(output, "index.html"), "utf8"), await readFile(join(output, "Beta_Mova.html"), "utf8"));
  await access(join(release, "functions", "festa", "[slug].js"));
  await assert.rejects(access(join(output, "supabase")));

  const origin = "http://localhost:8765";
  const handlers = new Map();
  const entries = new Map();
  const deleted = [];
  let cacheName;
  const cache = {
    async addAll(requests) {
      for (const request of requests) {
        assert.equal(request.cache, "reload");
        const file = resolve(output, "." + new URL(request.url).pathname);
        entries.set(request.url, await readFile(file, "utf8"));
      }
    },
    async match(asset) {
      const body = entries.get(asset.href ?? asset.url ?? asset);
      return body == null ? undefined : new Response(body);
    },
  };
  runInNewContext(workerSource, {
    URL, Request, Response,
    self: {
      registration: { scope: origin + "/" },
      clients: { async claim() {} },
      async skipWaiting() {},
      addEventListener(name, handler) { handlers.set(name, handler); },
    },
    caches: {
      async open(name) { cacheName = name; return cache; },
      async keys() { return ["mova-shell-v9", cacheName, "other-app"]; },
      async delete(name) { deleted.push(name); },
    },
    async fetch() { throw new Error("offline"); },
  });
  const dispatch = (type, request) => new Promise((resolveEvent) => {
    handlers.get(type)({ request, waitUntil: resolveEvent, respondWith: resolveEvent });
    if (type === "fetch" && request.method !== "GET") resolveEvent(undefined);
  });
  await dispatch("install");
  await dispatch("activate");
  assert.deepEqual(deleted, ["mova-shell-v9"]);
  const navigate = (pathname) => dispatch("fetch", { method: "GET", mode: "navigate", url: origin + pathname });
  assert.match(await (await navigate("/")).text(), /assets\/app\.js/);
  assert.match(await (await navigate("/festa/exemplo")).text(), /conexão|offline/i);
  assert.equal(await dispatch("fetch", { method: "POST", url: origin + "/auth" }), undefined);
});
