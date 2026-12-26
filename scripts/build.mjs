import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const project = fileURLToPath(new URL("../", import.meta.url));
const environment = process.argv[2] ?? "local";
if (!["local", "homologacao", "producao"].includes(environment)) {
  throw new Error("Use local, homologacao ou producao.");
}
const url = process.env.MOVA_SUPABASE_URL?.trim() ?? "";
const key = process.env.MOVA_SUPABASE_PUBLISHABLE_KEY?.trim() ?? "";
if (environment !== "local" && (!url || !key)) throw new Error("Informe a URL e a chave pública deste ambiente.");
if (!!url !== !!key) throw new Error("Configure a URL e a chave pública juntas.");
if (key && !key.startsWith("sb_publishable_")) throw new Error("Use uma chave pública sb_publishable_.");
if (url) {
  const target = new URL(url);
  const localHttp = environment === "local" && target.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname);
  if (target.protocol !== "https:" && !localHttp) throw new Error("Use HTTPS para o Supabase hospedado.");
  if (target.username || target.password || target.search || target.hash) throw new Error("URL Supabase inválida.");
}

const publicFiles = [
  "Beta_Mova.html", "mova.webmanifest", "offline.html", "gosma.png",
  "mova-drop.svg", "mova-icon-192.png", "mova-icon-512.png", "supabase-2.121.0.js",
  "supabase-LICENSE.txt", "assets/mova.css", "assets/boot.js", "assets/media.js", "assets/app.js",
];
const base = resolve(project, "dist", environment);
await mkdir(base, { recursive: true });
const release = await mkdtemp(join(base, "release-"));
const output = join(release, "public");
await mkdir(output);
const hash = createHash("sha256");
for (const file of publicFiles) {
  const contents = await readFile(join(project, file));
  await mkdir(resolve(output, file, ".."), { recursive: true });
  await writeFile(join(output, file), contents);
  hash.update(file).update(contents);
}
await cp(join(output, "Beta_Mova.html"), join(output, "index.html"));
await cp(join(project, "functions"), join(release, "functions"), { recursive: true });
const config = environment === "local" && !url && !key
  ? await readFile(join(project, "mova-config.js"), "utf8") + (process.env.MOVA_GOOGLE_MAPS_KEY ? "\nwindow.MOVA_GOOGLE_MAPS_KEY = " + JSON.stringify(process.env.MOVA_GOOGLE_MAPS_KEY) + ";\n" : "")
  : "window.MOVA_SUPABASE = " + JSON.stringify({ url, anonKey: key }) +
  ";\nwindow.MOVA_GOOGLE_MAPS_KEY = " + JSON.stringify(process.env.MOVA_GOOGLE_MAPS_KEY ?? "") + ";\n";
await writeFile(join(output, "mova-config.js"), config);
const worker = await readFile(join(project, "service-worker.js"), "utf8");
const version = hash.update(config).update(worker).digest("hex").slice(0, 16);
await writeFile(join(output, "service-worker.js"), worker.replace("mova-shell-dev", "mova-shell-" + version));
console.log(release);
