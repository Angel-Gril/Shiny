// Public configuration only. Credentials belong in the RU instance, never here.
export default Object.freeze({
  origin: "https://ru.shinyapi.com",
  apiBase: "https://ru.shinyapi.com/v1",
  // The separate RU instance must expose only this group to ordinary users.
  group: "default",
  catalogEndpoint: "/api/pricing",
  healthEndpoint: "/api/perf-metrics/summary?hours=24",
  supportEmail: "Ru_ShinyAPI@gmail.com",
  telegramUrl: "https://t.me/shinyapi",
  // Fallbacks for older RU backends; /api/status public_links takes precedence.
  telegramGroupUrl: "",
  supportUrl: "",
  // RU-only downloads. Public HTTPS links; no signed URLs, keys or user files.
  // {name: "Client", title: {ru: "...", en: "..."}, description: {ru: "...", en: "..."}, url: "https://..."}
  resources: [],
  sourceUrl: "https://github.com/Angel-Gril/Shiny/tree/commercial/ru-portal",
});
