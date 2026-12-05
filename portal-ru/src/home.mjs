import { homeContent } from "./home-content.mjs";

const glyphs = {
  arrow: "M5 12h14m-6-6 6 6-6 6",
  book: "M12 6v14m0-14C8 3 4 4 3 5v14c3-2 6-1 9 1 3-2 6-3 9-1V5c-1-1-5-2-9 1",
  code: "m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18",
  wallet: "M3 6h17v14H3V6Zm0 0 14-3v3m-2 6h6v5h-6z",
  copy: "M9 9h12v12H9zM15 9V3H3v12h6",
  download: "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4",
  check: "m4 12 5 5L20 6",
  moon: "M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10Z",
  menu: "M4 6h16M4 12h16M4 18h16",
  sparkle: "m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z",
};
export const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[name] || glyphs.arrow}"/></svg>`;
export const assetURL = (config, path) =>
  config.assetBase
    ? `${config.assetBase}/${path}`
    : new URL(path, import.meta.url).href;

export function renderHome(t, config, lang, helpers) {
  const { escapeHtml: e, catalog, codePanel } = helpers;
  const h = homeContent[lang];
  const p = h.particles;
  const link = (href, text, cls = "text-link", glyph = "arrow") =>
    `<a class="${cls}" href="${e(href)}">${e(text)}${icon(glyph, 15)}</a>`;
  const rows = h.guides
    .map(
      (g) =>
        `<a class="article-row" href="${e(g.link)}"><span class="tile-icon">${icon("book")}</span><div><h3>${e(g.title)}</h3><p>${e(g.text)}</p><span class="item-meta">${e(g.tag)}</span></div>${icon("arrow", 16)}</a>`,
    )
    .join("");
  const template = assetURL(config, "connection-info.json");
  return `<div class="main-home">
    <section class="hero particle-hero">
      <div class="particle-wordmark" aria-hidden="true">SHINY</div>
      <div class="particle-copy"><p class="eyebrow">${e(h.eyebrow)}</p><h1>${e(h.heroTitle).replace("\n", "<br>")}</h1><p class="lead">${e(h.intro).replace("\n", "<br>")}</p><div class="hero-buttons">${link("/sign-up", t.start, "btn btn-primary")}${link("/docs/#quickstart", h.quickstart)}</div><p class="particle-caption">${e(h.caption)}</p></div>
      <section class="particle-stage" data-particle-stage data-particle-state="static" aria-label="${e(p.label)}"><img class="particle-fallback" data-particle-fallback src="${e(assetURL(config, "assets/shiny-particle-fallback.svg"))}" alt="" width="600" height="600"><canvas data-particle-canvas aria-hidden="true"></canvas><p class="particle-status" data-particle-status role="status">${e(p.static)}</p><button class="particle-start" data-particle-start type="button" hidden>${e(p.play)}</button><div class="particle-controls" data-particle-controls hidden><div class="particle-groups" role="group" aria-label="${e(p.select)}">${["featured", "models", "geometry", "cosmos", "playful", "store"].map((id) => `<button type="button" data-particle-group="${id}" aria-pressed="${id === "featured"}">${e(p.groups[id])}</button>`).join("")}</div><div class="particle-navigation"><button type="button" data-particle-prev aria-label="${e(p.previous)}">←</button><select data-particle-select aria-label="${e(p.select)}"></select><button type="button" data-particle-next aria-label="${e(p.next)}">→</button></div><div class="particle-playback"><label><input type="checkbox" data-particle-autoplay checked>${e(p.autoplay)}</label><button type="button" data-particle-pause aria-pressed="false">${e(p.pause)}</button></div></div></section>
      <a class="particle-continue" href="#connect">${e(h.continue)}<span aria-hidden="true">↓</span></a>
    </section>
    <div class="ru-info-rail"><div class="container"><span class="signal" aria-hidden="true"></span><p>${e(h.info)}</p>${link("/wallet", t.wallet)}</div></div>
    <section class="particle-connect container" id="connect"><div><p class="kicker">${e(h.connectLabel)}</p><h2>${e(h.connectTitle)}</h2><p>${e(h.connectText)}</p>${link("/docs/", t.fullDocs)}</div><div class="code-demo"><div class="demo-bar"><div class="demo-dots"><i></i><i></i><i></i></div><span>${e(h.connectCode)}</span></div>${codePanel(t, config)}<div class="demo-foot"><span>API Base URL</span><strong>${e(config.apiBase)}</strong><button type="button" class="copy-button" data-copy-endpoint aria-label="${e(t.copy)} API Base URL">${icon("copy", 14)}</button></div><p class="protocol-note">${e(h.protocolNote)}</p></div></section>
    <section class="section container"><div class="section-heading"><div><p class="kicker">${e(h.journeyLabel)}</p><h2>${e(h.journeyTitle)}</h2><p>${e(h.journeyText)}</p></div>${link("/docs/", h.guidesAll)}</div><div class="quick-grid">${h.steps.map((s, i) => `<a class="quick-item" href="${e(s.link)}"><span class="tile-icon">${icon(["book", "code", "wallet", "code"][i], 22)}</span><div><h3>${e(s.title)}</h3><p>${e(s.text)}</p><span class="step">${e(s.tag)}</span></div><span class="arrow">${icon("arrow", 16)}</span></a>`).join("")}</div></section>
    <div class="container tool-shortcuts"><span>${e(h.tools)}</span>${[["CC Switch","cc-switch"], ["Codex","codex"], ["Claude Code","claude-code"], ["OpenCode","opencode"], ["Cherry Studio","cherry-studio"]].map(([name,id]) => link("/docs/#"+id, name, "tool-shortcut", "code")).join("")}${link("/docs/#api", h.apiDevelopment, "tool-shortcut", "code")}</div>
    <div class="home-catalog container">${catalog(t)}</div>
    <section class="section container"><div class="editorial-grid"><div><div class="column-heading"><h2>${e(h.guidesTitle)}</h2>${link("/docs/", h.guidesAll)}</div>${rows}</div><div><div class="column-heading"><h2>${e(h.resourcesTitle)}</h2>${link("/downloads/", h.resourcesAll)}</div><div class="download-row"><span class="tile-icon">${icon("code")}</span><div><h3>${e(h.templateTitle)}</h3><p>${e(h.templateText)}</p></div><a class="text-link" href="${e(template)}" download="shiny-ru-connection.json">${e(h.download)}${icon("download", 15)}</a></div><p class="resource-note">${e(h.resourcesNote)}</p></div></div></section>
    <section class="faq-section container"><div class="faq-layout"><div><p class="kicker">${e(h.helpLabel)}</p><h2>${e(h.helpTitle).replace("\n", "<br>")}</h2><p>${e(h.helpText)}</p>${link("/docs/#troubleshooting", t.troubleshooting)}<div class="community-links home-support-links" data-public-links>${helpers.publicLinks}</div></div><div class="faq-list">${h.faq.map(([q, a]) => `<details><summary>${e(q)}<span aria-hidden="true">+</span></summary><p>${e(a)}</p></details>`).join("")}</div></div></section>
  </div>`;
}

export function renderDownloads(t, config, lang, e) {
  const h = homeContent[lang];
  // Links can be configured independently; never render executable or insecure URLs.
  const resources = (config.resources || []).filter((r) => {
    try {
      const u = new URL(r.url, config.origin);
      return u.protocol === "https:" && !u.username && !u.password;
    } catch {
      return false;
    }
  });
  return `<section class="section docs-section"><p class="eyebrow">SHINY RU</p><h1>${e(h.allFiles)}</h1><p class="hero-intro">${e(h.filesIntro)}</p><div class="download-list"><article class="download-row"><span class="tile-icon">${icon("code")}</span><div><h2>${lang==="ru"?"Примеры для CLI и API":"CLI and API examples"}</h2><p>${lang==="ru"?"Codex, OpenCode и Python · без API-ключа":"Codex, OpenCode and Python · no API key"}</p></div><a class="button secondary" href="${e(assetURL(config,"examples/shiny-ru-examples.zip"))}" download="shiny-ru-examples.zip">${e(h.download)}${icon("download")}</a></article><article class="download-row"><span class="tile-icon">${icon("code")}</span><div><h2>${e(h.templateTitle)}</h2><p>${e(h.templateText)}</p></div><a class="button secondary" href="${e(assetURL(config, "connection-info.json"))}" download="shiny-ru-connection.json">${e(h.download)}${icon("download")}</a></article>${resources.map((r) => `<article class="download-row"><span class="tile-icon">${icon("download")}</span><div><h2>${e(r.title?.[lang] || r.title?.ru || r.name)}</h2><p>${e(r.description?.[lang] || r.description?.ru || "")}</p></div><a class="button secondary" href="${e(new URL(r.url, config.origin).href)}" rel="noopener noreferrer">${e(h.download)}${icon("arrow")}</a></article>`).join("")}</div>${!resources.length ? `<p class="muted resource-note">${e(h.filesEmpty)}</p>` : ""}<a class="text-link" href="/docs/#clients">${e(h.quickstart)} ↗</a></section>`;
}
