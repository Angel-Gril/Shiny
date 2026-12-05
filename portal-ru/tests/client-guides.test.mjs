import test from "node:test";
import assert from "node:assert/strict";
import {
  clientGuideContent,
  clientConfiguration,
  keyCommand,
  renderClientGuides,
  apiExample,
  downloadableExamples,
} from "../src/client-guides.mjs";
import config from "../site.config.mjs";
import { spawnSync } from "node:child_process";

test("each client guide has a direct anchor, setup instructions and an official source in both languages", () => {
  for (const language of ["ru", "en"]) {
    const html = renderClientGuides(config, language);
    for (const id of [
      "codex",
      "claude-code",
      "opencode",
      "cc-switch",
      "cherry-studio",
      "cline",
    ]) {
      assert.match(html, new RegExp(`id="${id}"`));
      assert.ok(clientGuideContent[language].clients[id].steps.length >= 3);
    }
    assert.match(html, /id="api"/);
    assert.match(html, /id="skills"/);
    assert.ok(!html.includes("https://shinyapi.com/"));
    assert.ok(!html.includes('type="password"'));
  }
});

test("Codex and Anthropic gateways retain their distinct endpoints and protocols", () => {
  const codex = clientConfiguration("codex", config, "gpt-fixture");
  assert.match(codex, /base_url = "https:\/\/ru.shinyapi.com\/v1"/);
  assert.match(codex, /wire_api = "responses"/);
  assert.match(codex, /env_key = "SHINY_API_KEY"/);
  const claude = keyCommand("windows", "claude-code", config, "claude-fixture");
  assert.match(claude, /ANTHROPIC_BASE_URL = 'https:\/\/ru.shinyapi.com'/);
  assert.ok(!claude.includes("shinyapi.com/v1"));
  assert.match(claude, /ANTHROPIC_AUTH_TOKEN/);
  assert.match(claude, /ANTHROPIC_MODEL/);
});

test("OpenCode JSON uses official provider configuration and environment substitution", () => {
  const data = JSON.parse(
    clientConfiguration("opencode", config, "model-fixture"),
  );
  assert.equal(data.providers.shiny.settings.baseURL, config.apiBase);
  assert.equal(data.providers.shiny.settings.apiKey, "{env:SHINY_API_KEY}");
  assert.equal(data.model, "shiny/model-fixture");
});

test("unsafe model input cannot enter executable command blocks", () => {
  for (const value of [
    'hello";$(whoami)',
    "model\nextra",
    "bad'; Remove-Item x",
    "`whoami`",
  ])
    assert.throws(() => keyCommand("windows", "codex", config, value));
  assert.match(
    keyCommand("linux", "codex", config, "cn:deepseek-v4.1-flash"),
    /cn:deepseek-v4.1-flash/,
  );
  for (const os of ["windows", "macos", "linux"])
    assert.ok(keyCommand(os, "codex", config, "gpt-fixture").length > 100);
});

test("API examples use real protocol-specific payloads and only environment credentials", () => {
  for (const protocol of ["responses", "chat", "messages"]) {
    const example = apiExample(protocol, config, "gpt-fixture");
    assert.match(example, /SHINY_API_KEY/);
    assert.match(example, /SHINY_MODEL/);
    if (protocol === "messages") {
      assert.match(example, /anthropic-version/);
      assert.match(example, /x-api-key/);
    } else assert.match(example, /Authorization/);
    assert.ok(!/sk-[a-zA-Z0-9_-]{20,}/.test(example));
  }
});

test("downloadable examples are key-free source files and documented as templates", () => {
  const files = downloadableExamples(config);
  assert.ok(files.has("README.md"));
  assert.ok(files.has("request.py"));
  assert.equal(
    JSON.parse(files.get("opencode.json")).providers.shiny.settings.apiKey,
    "{env:SHINY_API_KEY}",
  );
  assert.ok(files.get("README.md").includes("MODEL_ID"));
  for (const content of files.values())
    assert.ok(!/sk-[a-zA-Z0-9_-]{20,}/.test(content));
});

test("downloaded Python runs all three protocols through the HTTP boundary and TOML parses", () => {
  const files = downloadableExamples(config);
  const verify = String.raw`
import contextlib, io, json, os, sys, tomllib, urllib.request
files=json.load(sys.stdin)
assert tomllib.loads(files['codex.toml'])['model_providers']['shiny_ru']['wire_api']=='responses'
compile(files['request.py'], 'request.py', 'exec')
os.environ['SHINY_API_KEY']='synthetic-test-value'
os.environ['SHINY_MODEL']='fixture-model'
for protocol,route in [('responses','responses'),('chat','chat/completions'),('messages','messages')]:
    observed=[]
    def boundary(request, timeout):
        observed.append(request)
        assert timeout==120
        return io.BytesIO(b'{"ok":true}')
    urllib.request.urlopen=boundary
    sys.argv=['request.py','--protocol',protocol]
    with contextlib.redirect_stdout(io.StringIO()):
        exec(compile(files['request.py'], 'request.py', 'exec'), {'__name__':'__main__'})
    assert len(observed)==1
    req=observed[0]
    assert req.full_url=='https://ru.shinyapi.com/v1/'+route
    assert req.method=='POST'
    data=json.loads(req.data)
    assert data['model']=='fixture-model'
    headers={k.lower():v for k,v in req.headers.items()}
    if protocol=='messages':
        assert headers['x-api-key']=='synthetic-test-value'
        assert headers['anthropic-version']=='2023-06-01'
        assert 'authorization' not in headers
    else:
        assert headers['authorization']=='Bearer synthetic-test-value'
    if protocol=='responses': assert data['input']=='Reply with OK'
    else: assert data['messages'][0]['role']=='user'
print('Python protocol boundaries and TOML validated')
`;
  const result = spawnSync(
    process.env.PYTHON_BIN ||
      (process.platform === "win32" ? "python" : "python3"),
    ["-c", verify],
    { input: JSON.stringify(Object.fromEntries(files)), encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.error?.message || result.stderr);
});
