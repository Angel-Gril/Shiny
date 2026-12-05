import { readFile, writeFile, mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { tmpdir } from "node:os";
import config from "./site.config.mjs";
import {downloadableExamples} from "./src/client-guides.mjs";
import { translations } from "./src/i18n.mjs";
import { renderPage, publicRoutes, escapeHtml as e } from "./src/views.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = join(root, "dist");
const sourceNames = [
  "app.mjs",
  "catalog.mjs",
  "i18n.mjs",
  "views.mjs",
  "styles.css",
  "health.mjs",
  "home.mjs",
  "home-content.mjs",
  "public-links.mjs",
  "client-guides.mjs",
  "skin.css",
];
const files = new Map(
  await Promise.all(
    sourceNames.map(async (name) => [
      name,
      await readFile(join(root, "src", name), "utf8"),
    ]),
  ),
);
// Bun resolves the shared TypeScript parser into one static browser module.
// Runtime deployment remains HTML/CSS/JS; no Bun/Node server is needed.
const { spawnSync } = await import("node:child_process");
const bundled = spawnSync(process.env.BUN_BIN || "bun", ["build", join(root, "src", "billing.mjs"), "--target=browser", "--format=esm"], { encoding: "utf8", maxBuffer: 2 * 1024 * 1024 });
if (bundled.error || bundled.status !== 0) throw new Error(`Bun is required to build the shared pricing parser: ${bundled.error?.message || bundled.stderr}`);
files.set("billing.mjs", bundled.stdout);
files.set("config.mjs", `export default ${JSON.stringify(config)};\n`);
const examples=downloadableExamples(config);
for(const [name,content] of examples) files.set("examples/"+name,content);
const zip=spawnSync(process.env.PYTHON_BIN || (process.platform==="win32"?"python":"python3"), ["-c", "import io,json,sys,zipfile; b=io.BytesIO(); z=zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED); [(lambda i,v: (setattr(i,'compress_type',zipfile.ZIP_DEFLATED),z.writestr(i,v)))(zipfile.ZipInfo(n,(2026,12,5,0,0,0)),v) for n,v in json.load(sys.stdin)]; z.close(); sys.stdout.buffer.write(b.getvalue())"], {input:JSON.stringify([...examples]),maxBuffer:2*1024*1024});
if(zip.error || zip.status!==0)throw new Error("Python 3 is required to package the client examples: "+(zip.error?.message||zip.stderr));
files.set("examples/shiny-ru-examples.zip",zip.stdout);
// Reuse the domestic portal's source assets at build time. No runtime dependency
// on shinyapi.com or its content service; preserve upstream notices and font license.
const shared = join(root, "../portal");
for (const [source, target] of [
  ["styles.css", "portal-base.css"], ["particle.css", "particle.css"],
  ["paper.css", "paper.css"], ["particles.js", "particles.mjs"],
  ["assets/mark.svg", "icon.svg"], ["assets/shiny-particle-fallback.svg", "assets/shiny-particle-fallback.svg"],
  ["assets/bodoni-moda.ttf", "assets/bodoni-moda.ttf"],
]) files.set(target, await readFile(join(shared, "web", source)));
for (const name of ["LMM-LICENSE.txt", "LMM-NOTICE.txt", "brand-outlines.LICENSE", "ai-brand-outlines.LICENSE", "BODONI-OFL.txt"])
  files.set("licenses/" + name, await readFile(join(shared, "web/particle-licenses", name)));
files.set("connection-info.json", JSON.stringify({service:"Shiny RU", base_url:config.apiBase, api_key_environment_variable:"SHINY_API_KEY", documentation:config.origin+"/docs/"}, null, 2)+"\n");
const temporary = await mkdtemp(join(tmpdir(), "shiny-ru-particles-"));
try {
  const output = spawnSync(process.env.BUN_BIN || "bun", ["build", join(shared,"particles/index.ts"), "--outdir", temporary, "--splitting", "--target", "browser", "--minify", "--chunk-naming", "chunks/[name]-[hash].js"], {encoding:"utf8"});
  if (output.error || output.status !== 0) throw new Error("Particle build failed: " + (output.error?.message || output.stderr));
  for (const name of await readdir(temporary, {recursive:true})) {
    if (!name.endsWith(".js")) continue;
    files.set("particles/" + name.replaceAll("\\", "/"), await readFile(join(temporary, name)));
  }
} finally { await rm(temporary, {recursive:true, force:true}); }
const release = createHash("sha256")
  .update(Buffer.concat([...files.entries()].sort(([a],[b])=>a.localeCompare(b)).flatMap(([n,s])=>[Buffer.from(n+"\0"),Buffer.from(s),Buffer.from("\0")])))
  .digest("hex")
  .slice(0, 16);
const assets = `/ru-assets/${release}`;
await mkdir(join(dist, assets), { recursive: true });
await Promise.all(
  [...files].map(([name, source]) =>
    mkdir(join(dist, assets, name, ".."), {recursive:true}).then(()=>writeFile(join(dist, assets, name), source)),
  ),
);
for (const route of publicRoutes) {
  const title =
    route === "/"
      ? translations.ru.title
      : `${route === "/catalog/" ? translations.ru.models : route === "/docs/" ? translations.ru.docs : route === "/status/" ? translations.ru.healthTitle : route === "/downloads/" ? "Загрузки" : translations.ru.legal} — Shiny`;
  const styles = route === "/" ? ["portal-base.css", "particle.css", "paper.css", "skin.css"] : ["styles.css", "skin.css"];
  const html = `<!doctype html>\n<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#f6f4f0"><meta name="description" content="${e(translations.ru.description)}"><link rel="canonical" href="${e(config.origin + route)}"><link rel="icon" type="image/svg+xml" href="${assets}/icon.svg">${styles.map(n=>`<link rel="stylesheet" href="${assets}/${n}">`).join("")}<title>${e(title)}</title></head><body class="ru-portal${route === "/" ? " particle-home paper-portal" : ""}"><div id="app">${renderPage(route, "ru", {...config,assetBase:assets})}</div><script type="module" src="${assets}/app.mjs"></script></body></html>\n`;
  await mkdir(join(dist, route), { recursive: true });
  await writeFile(join(dist, route, "index.html"), html);
}
await writeFile(
  join(dist, "robots.txt"),
  `User-agent: *\nAllow: /\nSitemap: ${config.origin}/sitemap.xml\n`,
);
await writeFile(
  join(dist, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${publicRoutes.map((p) => `<url><loc>${e(config.origin + p)}</loc></url>`).join("")}</urlset>\n`,
);
console.log(
  `Built ${publicRoutes.length} public pages; assets ${assets}. Old immutable assets retained.`,
);
