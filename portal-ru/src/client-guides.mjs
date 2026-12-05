// Client examples are generated locally. Never collect or embed a usable API key.
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const clientIDs = [
  "codex",
  "claude-code",
  "opencode",
  "cc-switch",
  "cherry-studio",
  "cline",
];
const sources = {
  codex: [
    "https://developers.openai.com/codex/config-reference/",
    "https://developers.openai.com/codex/quickstart/",
  ],
  "claude-code": [
    "https://code.claude.com/docs/en/llm-gateway",
    "https://code.claude.com/docs/en/quickstart",
  ],
  opencode: [
    "https://opencode.ai/docs/providers/",
    "https://opencode.ai/docs/",
  ],
  "cc-switch": [
    "https://github.com/farion1231/cc-switch#quick-start",
    "https://github.com/farion1231/cc-switch/releases",
  ],
  "cherry-studio": [
    "https://docs.cherry-ai.com/",
    "https://github.com/CherryHQ/cherry-studio/releases",
  ],
  cline: [
    "https://docs.cline.bot/provider-config/openai-compatible",
    "https://docs.cline.bot/getting-started/installing-cline",
  ],
};

export const clientGuideContent = {
  ru: {
    title: "Подключите свой клиент",
    intro:
      "Выберите программу и систему. Скопируйте адрес и настройки, затем добавьте личный ключ в клиенте или локальном терминале.",
    client: "Программа",
    os: "Система",
    model: "ID модели",
    modelHint:
      "Скопируйте точный ID из каталога. MODEL_ID — место для вашей модели; её протокол должен подходить клиенту.",
    invalid:
      "Используйте ID модели из каталога: латинские буквы, цифры и символы . _ : / @ + -",
    before: "Перед настройкой",
    beforeText:
      "Создайте аккаунт, пополните баланс и выпустите API-ключ на ru.shinyapi.com. Используйте этот ключ и точный ID доступной вам модели.",
    key: "Мои API-ключи",
    catalog: "Выбрать модель",
    wallet: "Пополнить баланс",
    source: "Документация клиента",
    install: "Установка / загрузка",
    copy: "Скопировать",
    local: "1. Подготовьте локальный терминал",
    localText:
      "Команда спросит ключ без отображения ввода. Значения действуют в этом терминале. Запускайте CLI из него; после закрытия задайте переменные снова.",
    config: "2. Настройте клиент",
    merge:
      "Если файл уже существует, сохраните его копию и объедините нужные поля. Пример не должен стирать другие провайдеры и настройки.",
    verify: "3. Проверьте подключение",
    verifyText:
      "Запустите короткий запрос в клиенте. Откройте историю запросов RU и проверьте модель, статус и стоимость. Страница не отправляет запросы автоматически.",
    configFile: "Файл / поля настроек",
    launch: "Запуск",
    download: "Скачать примеры без ключа",
    examples:
      "Python-запросы, Codex TOML, OpenCode JSON и инструкция. Это шаблоны: задайте свой ключ и MODEL_ID.",
    protocol: "Протокол",
    noV1: "Корневой адрес, без /v1",
    withV1: "Адрес с /v1",
    current:
      "Формат соответствует текущей документации клиента. Проверьте версию перед объединением конфигурации.",
    apiTitle: "API: выберите нужный протокол",
    apiText:
      "Один адрес сервиса, разные форматы запросов. Выберите протокол из каталога модели. Пример использует стандартную библиотеку Python, без дополнительного SDK.",
    apiRun:
      "Сохраните блок как request.py. Задайте SHINY_API_KEY и SHINY_MODEL командой выше, затем выполните python request.py. Нужен Python 3.",
    skillsTitle: "Навыки и инструменты для агента",
    skillsText:
      "Это дополнительные инструкции и инструменты для вашего CLI, отдельные от API-доступа. Ни один навык не устанавливается автоматически.",
    skillsNote:
      "Откройте исходный проект, прочитайте SKILL.md, лицензию и требования. Каталоги, команды установки и совместимость зависят от клиента. Ключ Shiny в инструкции навыка не нужен.",
    examplesSource: "Исходный код примеров",
    checked: "Проверено по документации · 5 декабря 2026",
    clients: {
      codex: {
        name: "Codex CLI",
        tag: "Responses",
        summary: "Провайдер Shiny в пользовательском config.toml.",
        steps: [
          "Установите Codex по официальной инструкции и проверьте codex --version.",
          "Откройте пользовательский config.toml по пути ниже. Добавьте провайдер shiny_ru и модель с поддержкой Responses.",
          "Выполните блок подготовки терминала, сохраните TOML и запустите codex. Для расширения редактора также задайте переменную в окружении запуска редактора.",
        ],
        note: "Настройки провайдера должны быть в пользовательском файле. Проектный .codex/config.toml не заменяет настройки провайдера.",
      },
      "claude-code": {
        name: "Claude Code",
        tag: "Anthropic Messages",
        summary: "Корневой адрес и ключ шлюза в окружении терминала.",
        steps: [
          "Установите Claude Code по официальной инструкции и проверьте claude --version.",
          "Выберите модель Claude с протоколом Anthropic Messages. Выполните блок подготовки терминала; он задаст адрес, токен и модель.",
          "Запустите claude из этого же терминала. В /status проверьте активную модель; расходы смотрите в RU.",
        ],
        note: "ANTHROPIC_BASE_URL — адрес без /v1. Токен шлюза и подписка Claude — разные способы доступа; этот сеанс использует баланс RU.",
      },
      opencode: {
        name: "OpenCode",
        tag: "OpenAI compatible",
        summary: "Именованный провайдер и модель в opencode.json.",
        steps: [
          "Установите OpenCode и проверьте opencode --version.",
          "Создайте или объедините opencode.json по указанному пути. Поле apiKey читает SHINY_API_KEY из окружения.",
          "Запустите opencode из подготовленного терминала, выполните /models и выберите shiny/MODEL_ID.",
        ],
        note: "Ниже текущая схема providers / package / settings. Если ваша версия использует provider / npm / options, обновите клиент или используйте документацию этой версии; не смешивайте две схемы.",
      },
      "cc-switch": {
        name: "CC Switch",
        tag: "Менеджер CLI",
        summary: "Один интерфейс для настройки Codex и Claude Code.",
        steps: [
          "Установите CC Switch с официальной страницы Releases. В боковой панели выберите нужный CLI.",
          "Нажмите Add Provider / «+», выберите Custom. Для Codex используйте адрес с /v1 и Responses; для Claude Code — корневой адрес и Anthropic.",
          "Введите RU API-ключ в приложении, выберите модель и нажмите Enable. Запустите целевой CLI; для Codex перезапустите CLI или терминал после изменения.",
        ],
        note: "CC Switch настраивает выбранный CLI. Отдельный новый ключ или аккаунт для каждого приложения не обязателен; ограничения управляются на странице ключей RU.",
      },
      "cherry-studio": {
        name: "Cherry Studio",
        tag: "Чат-клиент",
        summary: "Свой OpenAI-совместимый провайдер для чата.",
        steps: [
          "Откройте Settings → Model Provider, добавьте своего провайдера с типом OpenAI.",
          "Укажите RU API-ключ и адрес с /v1. Добавьте модель с точным ID из каталога и поддержкой Chat Completions.",
          "Создайте ассистента/чат, выберите эту модель и отправьте короткое сообщение. Проверьте результат в истории RU.",
        ],
        note: "Названия полей могут различаться между версиями. Не используйте Responses-only модель в режиме Chat Completions; выберите соответствующий режим/модель.",
      },
      cline: {
        name: "Cline · VS Code",
        tag: "OpenAI Compatible",
        summary: "Адрес, ключ и ID модели в настройках расширения.",
        steps: [
          "Установите Cline в VS Code, откройте настройки расширения (значок шестерёнки).",
          "Выберите API Provider → OpenAI Compatible. Заполните Base URL, API Key и Model ID значениями ниже.",
          "Выберите модель с поддержкой Chat Completions и инструментов. Параметры контекста и вывода берите из документации модели; затем выполните небольшую задачу и проверьте логи RU.",
        ],
        note: "Успех обычного чата не гарантирует поддержку инструментов или изображений. Возможности должны поддерживать и модель, и выбранный маршрут.",
      },
    },
  },
  en: {
    title: "Connect your client",
    intro:
      "Choose your app and operating system. Copy the endpoint and configuration, then enter your personal key in the client or your local terminal.",
    client: "Client",
    os: "Operating system",
    model: "Model ID",
    modelHint:
      "Copy the exact ID from the catalog. MODEL_ID is a placeholder; choose a model with the protocol your client needs.",
    invalid: "Use a catalog model ID: letters, numbers and . _ : / @ + -",
    before: "Before you connect",
    beforeText:
      "Create an account, add funds and create an API key at ru.shinyapi.com. Use that key and the exact ID of a model available to your account.",
    key: "My API keys",
    catalog: "Choose a model",
    wallet: "Add funds",
    source: "Client documentation",
    install: "Install / download",
    copy: "Copy",
    local: "1. Prepare your local terminal",
    localText:
      "The command prompts for your key without echoing it. Variables apply to this terminal. Launch the CLI here; set them again after closing the terminal.",
    config: "2. Configure the client",
    merge:
      "If the file exists, back it up and merge the required fields. Keep your other providers and preferences.",
    verify: "3. Verify the connection",
    verifyText:
      "Send a short request in the client. Open RU usage logs and check the model, result and charge. This page does not send API requests automatically.",
    configFile: "Configuration file / fields",
    launch: "Launch",
    download: "Download key-free examples",
    examples:
      "Python requests, Codex TOML, OpenCode JSON and a README. These are templates: provide your own key and MODEL_ID.",
    protocol: "Protocol",
    noV1: "Root endpoint, without /v1",
    withV1: "Endpoint including /v1",
    current:
      "Matches the current client documentation. Check your version before merging configuration.",
    apiTitle: "API: choose the right protocol",
    apiText:
      "One service, different request formats. Use a protocol listed for your model. This example uses Python’s standard library, with no extra SDK.",
    apiRun:
      "Save the block as request.py. Set SHINY_API_KEY and SHINY_MODEL with the terminal command above, then run python request.py. Requires Python 3.",
    skillsTitle: "Agent skills and tools",
    skillsText:
      "Optional instructions and tools for your CLI, separate from API access. Nothing is installed automatically.",
    skillsNote:
      "Open the original project and review SKILL.md, its license and requirements. Install paths, commands and compatibility depend on your client. A skill instruction does not need your Shiny key.",
    examplesSource: "Example source code",
    checked: "Checked against documentation · 5 December 2026",
    clients: {
      codex: {
        name: "Codex CLI",
        tag: "Responses",
        summary: "A Shiny provider in your user config.toml.",
        steps: [
          "Install Codex using its official instructions and check codex --version.",
          "Open the user config.toml path below. Add shiny_ru and a model that supports Responses.",
          "Run the terminal setup, save the TOML and launch codex. For an editor extension, also set the variable in the environment that launches the editor.",
        ],
        note: "Provider settings belong in the user configuration. A project-local .codex/config.toml does not replace provider configuration.",
      },
      "claude-code": {
        name: "Claude Code",
        tag: "Anthropic Messages",
        summary:
          "Root endpoint and gateway credentials in your terminal environment.",
        steps: [
          "Install Claude Code from its official instructions and check claude --version.",
          "Select a Claude model with Anthropic Messages support. Run the terminal setup to set the endpoint, token and model.",
          "Launch claude from the same terminal. Check the active model with /status and view charges in RU.",
        ],
        note: "ANTHROPIC_BASE_URL has no /v1 suffix. A gateway token and a Claude subscription are different access methods; this session uses your RU balance.",
      },
      opencode: {
        name: "OpenCode",
        tag: "OpenAI compatible",
        summary: "A named provider and model in opencode.json.",
        steps: [
          "Install OpenCode and check opencode --version.",
          "Create or merge opencode.json at the path below. apiKey reads SHINY_API_KEY from your environment.",
          "Launch opencode from the prepared terminal, use /models and select shiny/MODEL_ID.",
        ],
        note: "Uses the current providers / package / settings schema. If your version uses provider / npm / options, update or follow its version-specific documentation; do not combine schemas.",
      },
      "cc-switch": {
        name: "CC Switch",
        tag: "CLI manager",
        summary: "Configure Codex and Claude Code from one interface.",
        steps: [
          "Install CC Switch from its official Releases page. Select the CLI in the sidebar.",
          "Choose Add Provider / “+” and Custom. For Codex use the /v1 endpoint and Responses; for Claude Code use the root endpoint and Anthropic.",
          "Enter your RU key in the app, choose a model and click Enable. Launch the target CLI; restart Codex or its terminal after changing the provider.",
        ],
        note: "CC Switch manages the selected CLI. Separate accounts or keys are optional; you can manage key limits in RU.",
      },
      "cherry-studio": {
        name: "Cherry Studio",
        tag: "Chat client",
        summary: "A custom OpenAI-compatible provider for chat.",
        steps: [
          "Open Settings → Model Provider and add a provider of type OpenAI.",
          "Enter your RU key and the /v1 endpoint. Add the exact catalog model ID with Chat Completions support.",
          "Create an assistant/chat, select the model and send a short message. Check the request in RU usage logs.",
        ],
        note: "Field names can vary by version. A Responses-only model needs its matching mode; it cannot use Chat Completions.",
      },
      cline: {
        name: "Cline · VS Code",
        tag: "OpenAI Compatible",
        summary: "Endpoint, key and model ID in the extension settings.",
        steps: [
          "Install Cline in VS Code and open its settings (gear icon).",
          "Set API Provider → OpenAI Compatible. Fill Base URL, API Key and Model ID using the fields below.",
          "Choose a model supporting Chat Completions and tools. Use the model’s documented context/output settings, try a small task and check RU logs.",
        ],
        note: "A successful chat does not prove tool or image support. Both the model and its route need those capabilities.",
      },
    },
  },
};

function modelID(value = "MODEL_ID") {
  const model = String(value).trim() || "MODEL_ID";
  if (!/^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,254}$/.test(model))
    throw new Error("Invalid model ID");
  return model;
}
function endpoints(config) {
  const url = new URL(config.apiBase);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error("Invalid public API endpoint");
  const base = url.href.replace(/\/+$/, "");
  return { base, root: base.replace(/\/v1$/, "") };
}
export function keyCommand(os, client, config, model = "MODEL_ID") {
  model = modelID(model);
  const { root } = endpoints(config);
  const windows = os === "windows";
  let code;
  if (windows)
    code =
      '$env:SHINY_API_KEY = [System.Net.NetworkCredential]::new("", (Read-Host "RU API key" -AsSecureString)).Password\n' +
      `$env:SHINY_MODEL = '${model}'`;
  else if (os === "macos")
    code =
      'read -rs "SHINY_API_KEY?RU API key: "\nexport SHINY_API_KEY\nprintf "\\n"\n' +
      `export SHINY_MODEL='${model}'`;
  else
    code =
      'read -rs -p "RU API key: " SHINY_API_KEY\nexport SHINY_API_KEY\nprintf "\\n"\n' +
      `export SHINY_MODEL='${model}'`;
  if (client === "claude-code")
    code += windows
      ? `\n$env:ANTHROPIC_BASE_URL = '${root}'\n$env:ANTHROPIC_AUTH_TOKEN = $env:SHINY_API_KEY\n$env:ANTHROPIC_MODEL = $env:SHINY_MODEL`
      : `\nexport ANTHROPIC_BASE_URL='${root}'\nexport ANTHROPIC_AUTH_TOKEN="$SHINY_API_KEY"\nexport ANTHROPIC_MODEL="$SHINY_MODEL"`;
  return code;
}
export function clientConfiguration(client, config, model = "MODEL_ID") {
  model = modelID(model);
  const { base, root } = endpoints(config);
  if (client === "codex")
    return `model_provider = "shiny_ru"\nmodel = "${model}"\n\n[model_providers.shiny_ru]\nname = "Shiny RU"\nbase_url = "${base}"\nwire_api = "responses"\nenv_key = "SHINY_API_KEY"`;
  if (client === "opencode")
    return JSON.stringify(
      {
        $schema: "https://opencode.ai/config.json",
        model: "shiny/" + model,
        providers: {
          shiny: {
            name: "Shiny RU",
            package: "@opencode/ai/providers/openai-compatible",
            settings: { baseURL: base, apiKey: "{env:SHINY_API_KEY}" },
            models: { [model]: { name: model } },
          },
        },
      },
      null,
      2,
    );
  if (client === "claude-code")
    return `ANTHROPIC_BASE_URL = ${root}\nANTHROPIC_AUTH_TOKEN = SHINY_API_KEY (local environment)\nANTHROPIC_MODEL = ${model}`;
  if (client === "cc-switch")
    return `Codex\n  Base URL: ${base}\n  Wire API: Responses\n\nClaude Code\n  Base URL: ${root}\n  Protocol: Anthropic Messages\n\nAPI Key: YOUR_RU_API_KEY\nModel ID: ${model}`;
  return `API Provider: ${client === "cline" ? "OpenAI Compatible" : "OpenAI"}\nBase URL: ${base}\nAPI Key: YOUR_RU_API_KEY\nModel ID: ${model}\nProtocol: Chat Completions`;
}

export function apiExample(protocol, config, model = "MODEL_ID") {
  model = modelID(model);
  const { base } = endpoints(config);
  const route =
    protocol === "messages"
      ? "messages"
      : protocol === "chat"
        ? "chat/completions"
        : "responses";
  const payload =
    protocol === "responses"
      ? '{"model": model, "input": "Reply with OK", "max_output_tokens": 128}'
      : '{"model": model, "messages": [{"role": "user", "content": "Reply with OK"}], "max_tokens": 128}';
  const headers =
    protocol === "messages"
      ? '"x-api-key": key, "anthropic-version": "2023-06-01"'
      : '"Authorization": "Bearer " + key';
  return `import json\nimport os\nimport urllib.request\n\nkey = os.environ["SHINY_API_KEY"]\nmodel = os.environ.get("SHINY_MODEL", "${model}")\nif model == "MODEL_ID":\n    raise SystemExit("Set SHINY_MODEL to a model ID from the RU catalog")\n\nrequest = urllib.request.Request(\n    "${base}/${route}",\n    data=json.dumps(${payload}).encode("utf-8"),\n    headers={"Content-Type": "application/json", ${headers}},\n    method="POST",\n)\nwith urllib.request.urlopen(request, timeout=120) as response:\n    print(json.dumps(json.load(response), ensure_ascii=False, indent=2))\n`;
}

export function downloadableExamples(config) {
  const request = apiExample("responses", config)
    .replace("import json\n", "import argparse\nimport json\n", 1)
    .replace(
      "key = os.environ",
      `parser = argparse.ArgumentParser()\nparser.add_argument("--protocol", choices=["responses", "chat", "messages"], default="responses")\nargs = parser.parse_args()\n\nkey = os.environ`,
    )
    .replace(
      "request = urllib.request.Request(",
      `route = {"responses": "responses", "chat": "chat/completions", "messages": "messages"}[args.protocol]\npayload = {"model": model, "input": "Reply with OK", "max_output_tokens": 128}\nheaders = {"Content-Type": "application/json", "Authorization": "Bearer " + key}\nif args.protocol != "responses":\n    payload = {"model": model, "messages": [{"role": "user", "content": "Reply with OK"}], "max_tokens": 128}\nif args.protocol == "messages":\n    headers = {"Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01"}\nrequest = urllib.request.Request(`,
    )
    .replace(
      `"${endpoints(config).base}/responses"`,
      `"${endpoints(config).base}/" + route`,
    )
    .replace(
      'data=json.dumps({"model": model, "input": "Reply with OK", "max_output_tokens": 128}).encode("utf-8"),',
      'data=json.dumps(payload).encode("utf-8"),',
    )
    .replace(
      'headers={"Content-Type": "application/json", "Authorization": "Bearer " + key},',
      "headers=headers,",
    );
  return new Map([
    [
      "README.md",
      `# Shiny RU examples / Примеры\n\nDocumentation / Инструкция: ${config.origin}/docs/#clients\n\nThese are key-free templates, not an installer. / Это шаблоны без ключа, не установщик.\n\n1. Create a RU API key. / Создайте API-ключ RU.\n2. Set SHINY_API_KEY locally and SHINY_MODEL to a catalog MODEL_ID. See the OS-specific commands in the guide. / Задайте SHINY_API_KEY и SHINY_MODEL в терминале.\n3. Python 3: python request.py --protocol responses (or chat / messages, if supported by the model). Sends one real request using your balance. / Отправляет один реальный запрос.\n4. Merge codex.toml or opencode.json into your client configuration; replace MODEL_ID and keep existing settings. / Объедините настройки клиента, замените MODEL_ID.\n\nNo key is embedded or uploaded by the documentation page. Do not publish your local secrets.\nOnly use a model/protocol your RU account can access. A template is not a model availability check.\n`,
    ],
    ["request.py", request],
    ["codex.toml", clientConfiguration("codex", config) + "\n"],
    ["opencode.json", clientConfiguration("opencode", config) + "\n"],
  ]);
}

const codeBlock = (code, id, label, copy) =>
  `<div class="guide-code"><div class="guide-code-bar"><span>${escape(label)}</span><button type="button" class="copy-button" data-copy-guide="${id}">${escape(copy)} ⧉</button></div><pre><code id="${id}">${escape(code)}</code></pre></div>`;
export function renderClientGuides(config, language = "ru") {
  const t = clientGuideContent[language] || clientGuideContent.ru;
  const { base, root } = endpoints(config);
  const buttons = clientIDs
    .map(
      (id, i) =>
        `<button type="button" id="choose-${id}" role="tab" data-client="${id}" aria-selected="${i === 0}" aria-controls="${id}" tabindex="${i === 0 ? 0 : -1}"><strong>${escape(t.clients[id].name)}</strong><span>${escape(t.clients[id].tag)}</span></button>`,
    )
    .join("");
  const panels = clientIDs
    .map((id, i) => {
      const c = t.clients[id];
      const cli = ["codex", "claude-code", "opencode"].includes(id);
      const file =
        id === "codex"
          ? "%USERPROFILE%\\.codex\\config.toml"
          : id === "opencode"
            ? "%USERPROFILE%\\.config\\opencode\\opencode.json"
            : t.configFile;
      return `<article class="client-panel" id="${id}" role="tabpanel" aria-labelledby="choose-${id}"${i ? " hidden" : ""}><div class="guide-heading"><div><p class="eyebrow">${escape(c.tag)}</p><h3>${escape(c.name)}</h3><p>${escape(c.summary)}</p></div><div class="guide-links"><a href="${sources[id][1]}" target="_blank" rel="noopener noreferrer">${escape(t.install)} ↗</a><a href="${sources[id][0]}" target="_blank" rel="noopener noreferrer">${escape(t.source)} ↗</a></div></div><ol class="client-steps">${c.steps.map((s) => `<li>${escape(s)}</li>`).join("")}</ol>${cli ? `<h4>${escape(t.local)}</h4><p class="muted">${escape(t.localText)}</p>${codeBlock(keyCommand("windows", id, config), "terminal-" + id, "PowerShell", t.copy)}` : ""}<h4>${escape(t.config)}</h4><p class="guide-path" data-guide-path="${id}">${escape(file)}</p>${codeBlock(clientConfiguration(id, config), "config-" + id, id === "codex" ? "TOML" : id === "opencode" ? "JSON" : t.configFile, t.copy)}${id === "codex" || id === "opencode" ? `<p class="muted">${escape(t.merge)}</p>` : ""}<p class="guide-note">${escape(c.note)}</p>${cli ? codeBlock(id === "claude-code" ? "claude" : id === "codex" ? "codex" : "opencode", "launch-" + id, t.launch, t.copy) : ""}<h4>${escape(t.verify)}</h4><p>${escape(t.verifyText)} <a href="/usage-logs/common">${escape(language === "ru" ? "История запросов" : "Usage logs")} ↗</a></p></article>`;
    })
    .join("");
  const skills = [
    [
      "anthropics/skills",
      "https://github.com/anthropics/skills",
      language === "ru"
        ? "Официальные примеры навыков: документы, интерфейсы и тестирование."
        : "Official skill examples for documents, interfaces and testing.",
    ],
    [
      "openai/skills",
      "https://github.com/openai/skills",
      language === "ru"
        ? "Каталог навыков для Codex и инструкции по установке."
        : "A skill catalog for Codex with installation guidance.",
    ],
    [
      "Vercel Agent Skills",
      "https://github.com/vercel-labs/agent-skills",
      language === "ru"
        ? "Практики React и веб-интерфейсов."
        : "React and web interface practices.",
    ],
    [
      "Agent Browser",
      "https://github.com/vercel-labs/agent-browser",
      language === "ru"
        ? "Инструмент браузера для автоматизации и проверки интерфейсов."
        : "A browser tool for automation and interface checks.",
    ],
  ];
  return `<section class="section client-guides" id="clients"><p class="eyebrow">SHINY / CLIENTS</p><h2>${escape(t.title)}</h2><p class="hero-intro">${escape(t.intro)}</p><div class="guide-prerequisites"><strong>${escape(t.before)}</strong><p>${escape(t.beforeText)}</p><div class="guide-links"><a href="/keys">${escape(t.key)} ↗</a><a href="/wallet">${escape(t.wallet)} ↗</a><a href="/catalog/">${escape(t.catalog)} ↗</a></div></div><div class="client-guide-layout"><div class="client-picker" role="tablist" aria-label="${escape(t.client)}" aria-orientation="vertical">${buttons}</div><div class="client-workspace"><div class="guide-controls"><label>${escape(t.os)}<select data-guide-os><option value="windows">Windows · PowerShell</option><option value="macos">macOS · zsh</option><option value="linux">Linux · bash</option></select></label><label>${escape(t.model)}<input data-guide-model list="guide-model-options" placeholder="MODEL_ID" maxlength="255" autocomplete="off" spellcheck="false" aria-describedby="guide-model-hint guide-model-error"></label><datalist id="guide-model-options"></datalist><p id="guide-model-hint" class="small muted">${escape(t.modelHint)}</p><p id="guide-model-error" class="guide-error" role="alert" hidden>${escape(t.invalid)}</p></div>${panels}</div></div><div class="guide-download"><div><a class="button" href="${escape(config.assetBase ? config.assetBase + "/examples/shiny-ru-examples.zip" : new URL("examples/shiny-ru-examples.zip", import.meta.url).href)}" download="shiny-ru-examples.zip">${escape(t.download)} ↓</a><p class="small muted">${escape(t.examples)}</p></div><a href="https://github.com/Angel-Gril/Shiny/tree/commercial/ru-portal/portal-ru/src/client-guides.mjs" target="_blank" rel="noopener noreferrer">${escape(t.examplesSource)} ↗</a></div><p class="small muted">${escape(t.checked)}</p></section><section class="section api-guide" id="api"><p class="eyebrow">SHINY / API</p><h2>${escape(t.apiTitle)}</h2><p class="hero-intro">${escape(t.apiText)}</p><div class="api-tabs" role="tablist" aria-label="${escape(t.protocol)}">${[
    ["responses", "Responses"],
    ["chat", "Chat Completions"],
    ["messages", "Anthropic Messages"],
  ]
    .map(
      ([id, label], i) =>
        `<button type="button" role="tab" data-api-protocol="${id}" aria-selected="${i === 0}" aria-controls="api-${id}" id="choose-api-${id}" tabindex="${i === 0 ? 0 : -1}">${label}</button>`,
    )
    .join(
      "",
    )}</div>${["responses", "chat", "messages"].map((id, i) => `<div role="tabpanel" id="api-${id}" aria-labelledby="choose-api-${id}"${i ? " hidden" : ""}>${codeBlock(apiExample(id, config), "api-code-" + id, "Python 3", t.copy)}</div>`).join("")}<p>${escape(t.apiRun)}</p><dl class="protocol-addresses"><dt>Responses</dt><dd><code>${escape(base)}/responses</code></dd><dt>Chat Completions</dt><dd><code>${escape(base)}/chat/completions</code></dd><dt>Anthropic Messages</dt><dd><code>${escape(root)}/v1/messages</code></dd></dl></section><section class="section skills-guide" id="skills"><p class="eyebrow">SHINY / SKILLS</p><h2>${escape(t.skillsTitle)}</h2><p class="hero-intro">${escape(t.skillsText)}</p><div class="skill-source-list">${skills.map(([name, url, text]) => `<a href="${url}" target="_blank" rel="noopener noreferrer"><strong>${escape(name)} ↗</strong><span>${escape(text)}</span></a>`).join("")}</div><p class="muted">${escape(t.skillsNote)}</p></section>`;
}

export function mountClientGuides(root, config, onCopy, state = {}) {
  if (!root.querySelector("#clients"))
    return {
      setModels() {},
      getState() {
        return state;
      },
      dispose() {},
    };
  let client = clientIDs.includes(state.client) ? state.client : "codex";
  let os = ["windows", "macos", "linux"].includes(state.os)
    ? state.os
    : "windows";
  let protocol = ["responses", "chat", "messages"].includes(state.protocol)
    ? state.protocol
    : "responses";
  const input = root.querySelector("[data-guide-model]");
  input.value = state.model || "";
  root.querySelector("[data-guide-os]").value = os;
  const setClient = (id, focus = false) => {
    if (!clientIDs.includes(id)) return;
    client = id;
    for (const button of root.querySelectorAll("[data-client]")) {
      const active = button.dataset.client === id;
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
      if (active && focus) button.focus();
    }
    for (const panel of root.querySelectorAll(".client-panel"))
      panel.hidden = panel.id !== id;
  };
  const update = () => {
    let model;
    try {
      model = modelID(input.value);
      input.setAttribute("aria-invalid", "false");
      root.querySelector("#guide-model-error").hidden = true;
    } catch {
      input.setAttribute("aria-invalid", "true");
      root.querySelector("#guide-model-error").hidden = false;
      for (const b of root.querySelectorAll("[data-copy-guide]"))
        b.disabled = true;
      return;
    }
    for (const b of root.querySelectorAll("[data-copy-guide]"))
      b.disabled = false;
    for (const id of clientIDs) {
      const terminal = root.querySelector("#terminal-" + id);
      if (terminal) {
        terminal.textContent = keyCommand(os, id, config, model);
        terminal
          .closest(".guide-code")
          .querySelector(".guide-code-bar span").textContent =
          os === "windows" ? "PowerShell" : os === "macos" ? "zsh" : "bash";
      }
      root.querySelector("#config-" + id).textContent = clientConfiguration(
        id,
        config,
        model,
      );
      const file = root.querySelector(`[data-guide-path="${id}"]`);
      if (id === "codex")
        file.textContent =
          os === "windows"
            ? "%USERPROFILE%\\.codex\\config.toml"
            : "~/.codex/config.toml";
      if (id === "opencode")
        file.textContent =
          os === "windows"
            ? "%USERPROFILE%\\.config\\opencode\\opencode.json"
            : "~/.config/opencode/opencode.json";
    }
    for (const id of ["responses", "chat", "messages"])
      root.querySelector("#api-code-" + id).textContent = apiExample(
        id,
        config,
        model,
      );
  };
  const setProtocol = (id) => {
    protocol = id;
    for (const item of root.querySelectorAll("[data-api-protocol]")) {
      const active = item.dataset.apiProtocol === id;
      item.setAttribute("aria-selected", String(active));
      item.tabIndex = active ? 0 : -1;
      root.querySelector("#api-" + item.dataset.apiProtocol).hidden = !active;
    }
  };
  const selectHash = () => {
    let id;
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch {
      return;
    }
    if (clientIDs.includes(id)) {
      setClient(id);
      requestAnimationFrame(() =>
        root.querySelector("#" + id)?.scrollIntoView({ block: "start" }),
      );
    }
  };
  const click = (event) => {
    const b = event.target.closest("button");
    if (!b) return;
    if (b.matches("[data-client]")) {
      setClient(b.dataset.client);
      history.replaceState(null, "", "#" + client);
    }
    if (b.matches("[data-copy-guide]")) {
      const code = root.querySelector("#" + b.dataset.copyGuide);
      if (code && !b.disabled) onCopy(code.textContent);
    }
    if (b.matches("[data-api-protocol]")) setProtocol(b.dataset.apiProtocol);
  };
  const keyboard = (event) => {
    const button = event.target.closest('[role="tab"]');
    if (
      !button ||
      ![
        "ArrowDown",
        "ArrowUp",
        "ArrowLeft",
        "ArrowRight",
        "Home",
        "End",
      ].includes(event.key)
    )
      return;
    const items = [
      ...button.closest('[role="tablist"]').querySelectorAll('[role="tab"]'),
    ];
    let index = items.indexOf(button);
    if (event.key === "Home") index = 0;
    else if (event.key === "End") index = items.length - 1;
    else
      index =
        (index +
          (["ArrowDown", "ArrowRight"].includes(event.key) ? 1 : -1) +
          items.length) %
        items.length;
    event.preventDefault();
    items[index].click();
    items[index].focus();
  };
  const change = (event) => {
    if (event.target.matches("[data-guide-os]")) {
      os = event.target.value;
      update();
    }
  };
  root.addEventListener("click", click);
  root.addEventListener("keydown", keyboard);
  root.addEventListener("change", change);
  input.addEventListener("input", update);
  window.addEventListener("hashchange", selectHash);
  setClient(client);
  setProtocol(protocol);
  update();
  selectHash();
  return {
    getState() {
      return { client, os, protocol, model: input.value };
    },
    setModels(models) {
      const list = root.querySelector("#guide-model-options");
      if (!list) return;
      list.replaceChildren(
        ...models.map((m) => {
          const option = document.createElement("option");
          option.value = m.id;
          return option;
        }),
      );
    },
    dispose() {
      root.removeEventListener("click", click);
      root.removeEventListener("keydown", keyboard);
      root.removeEventListener("change", change);
      input.removeEventListener("input", update);
      window.removeEventListener("hashchange", selectHash);
    },
  };
}
