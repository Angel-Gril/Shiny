// Public contact settings only; never inspect account tokens or OAuth secrets.
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function httpsURL(value, telegram = false) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return "";
    if (telegram && url.hostname !== "t.me") return "";
    return url.href;
  } catch {
    return "";
  }
}

export function resolvePublicLinks(data, config) {
  const links = isRecord(data?.public_links)
    ? data.public_links
    : {
        telegram_channel_url: config.telegramUrl,
        telegram_group_url: config.telegramGroupUrl,
        support_url: config.supportUrl,
        support_email: config.supportEmail,
      };
  const email = typeof links.support_email === "string" ? links.support_email.trim() : "";
  return {
    telegram_channel_url: httpsURL(links.telegram_channel_url, true),
    telegram_group_url: httpsURL(links.telegram_group_url, true),
    support_url: httpsURL(links.support_url),
    support_email: /^[^\s@<>:?&#]+@[^\s@<>:?&#]+\.[^\s@<>:?&#]+$/.test(email) ? email : "",
  };
}

export async function fetchPublicLinks(config, signal, fetcher = fetch) {
  const response = await fetcher("/api/status", {
    credentials: "omit",
    cache: "no-store",
    signal,
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error("Public settings are unavailable");
  const result = await response.json();
  if (result.success !== true) throw new Error("Public settings are unavailable");
  return resolvePublicLinks(result.data, config);
}
