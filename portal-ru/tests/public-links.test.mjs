import test from "node:test";
import assert from "node:assert/strict";
import { fetchPublicLinks, resolvePublicLinks } from "../src/public-links.mjs";
import { renderPage } from "../src/views.mjs";
import { homeContent } from "../src/home-content.mjs";
import config from "../site.config.mjs";

test("older backends retain static contact defaults but configured empty links stay hidden", () => {
  assert.equal(resolvePublicLinks({}, config).telegram_channel_url, config.telegramUrl);
  const cleared = resolvePublicLinks({ public_links: {} }, config);
  assert.deepEqual(Object.values(cleared), ["", "", "", ""]);
  const html = renderPage("/", "ru", config, cleared);
  assert.ok(!html.includes('href="https://t.me/shinyapi"'));
  assert.ok(!html.includes('href="mailto:'));
});

test("runtime contacts replace defaults on all public routes with distinct channel, group and support labels", () => {
  const links = resolvePublicLinks({ public_links: {
    telegram_channel_url: "https://t.me/ru_news",
    telegram_group_url: "https://t.me/ru_community",
    support_url: "https://t.me/ru_help_bot",
    support_email: "ru-support@example.com",
  } }, config);
  for (const [lang, labels] of [["ru", ["Telegram-канал", "Сообщество", "Поддержка", "Поддержка по email"]], ["en", ["Telegram channel", "Community", "Support", "Email support"]]]) {
    for (const route of ["/", "/catalog/", "/docs/", "/downloads/", "/status/", "/legal/"]) {
      const html = renderPage(route, lang, config, links);
      assert.ok(!html.includes('href="https://t.me/shinyapi"'));
      for (const label of labels) assert.ok(html.includes(`>${label}</a>`), `${lang} ${route}: ${label}`);
      assert.ok(html.includes('href="mailto:ru-support@example.com"'));
    }
  }
});

test("invalid or credential-bearing contact URLs never become executable links", () => {
  const links = resolvePublicLinks({ public_links: {
    telegram_channel_url: "javascript:alert(1)",
    telegram_group_url: "https://attacker.example/t.me/community",
    support_url: "https://user:password@example.com",
    support_email: "support@example.com?subject=injected",
  } }, config);
  assert.deepEqual(Object.values(links), ["", "", "", ""]);
});

test("public settings use same-origin unauthenticated requests and reject unsuccessful responses", async () => {
  const calls = [];
  const controller = new AbortController();
  const links = await fetchPublicLinks(config, controller.signal, async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ success: true, data: { public_links: {} } }) };
  });
  assert.equal(calls[0].url, "/api/status");
  assert.equal(calls[0].options.credentials, "omit");
  assert.equal(calls[0].options.cache, "no-store");
  assert.equal(calls[0].options.signal, controller.signal);
  assert.deepEqual(Object.values(links), ["", "", "", ""]);
  await assert.rejects(fetchPublicLinks(config, undefined, async () => ({ ok: false })));
  await assert.rejects(fetchPublicLinks(config, undefined, async () => ({ ok: true, json: async () => ({ success: false }) })));
});

test("Russian and English onboarding follow account, key, funds, connection order", () => {
  for (const lang of ["ru", "en"]) {
    assert.deepEqual(homeContent[lang].steps.map(step => step.link), ["/sign-up", "/keys", "/wallet", "/docs/#clients"]);
    const html = renderPage("/docs/", lang, config);
    assert.ok(html.includes('<span class="step-number">04</span>'));
  }
});
