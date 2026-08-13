import "./style.css";
import {
  convertColor,
  findColorMatches,
  formatAlpha,
  parseColor,
  toHex,
  type ColorMatch,
  type ColorResult,
  type Rgb,
} from "./color-transform";

const DEFAULT_BACKGROUND = "#17212b";
const DEFAULT_ALPHA = 0.65;
const DEFAULT_INPUT = "#f4a261\nrgb(42 157 143)\n#663399\nhsl(8 82% 68%)";
const SETTINGS_STORAGE_KEY = "acl:settings";
const THEME_STORAGE_KEY = "acl:theme";

type SavedSettings = {
  readonly background: string;
  readonly alpha: number;
  readonly source: string;
};

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("アプリの表示領域が見つかりません。");
}

app.innerHTML = `
  <main class="shell">
    <header class="hero">
      <div class="brand">
        <h1>Alpha Color Lab</h1>
      </div>
      <p class="intro">背景の上で指定した色に見える、半透明の CSS カラーをつくります。</p>
      <button id="theme-toggle" class="theme-toggle" type="button" aria-pressed="false">ダークモード</button>
    </header>

    <section class="workspace" aria-label="色の変換">
      <aside class="controls panel">
        <div class="panel-heading">
          <span class="step">01</span>
          <div>
            <h2>条件を決める</h2>
            <p>背景色と重ねる濃さ</p>
          </div>
        </div>

        <label class="field-label" for="background">背景色</label>
        <div class="background-input">
          <input id="background" type="text" value="${DEFAULT_BACKGROUND}" spellcheck="false" autocomplete="off" />
          <input id="background-picker" class="color-picker" type="color" value="#17212b" aria-label="背景色を選択" />
        </div>
        <p class="field-hint">CSS で解析できる色を入力できます。右の色選択ボタンから HEX を選べます。</p>
        <p class="field-error" id="background-error" role="alert"></p>

        <div class="alpha-heading">
          <label class="field-label" for="alpha">アルファ値</label>
          <output id="alpha-output" for="alpha">65%</output>
        </div>
        <input id="alpha" type="range" min="0.01" max="1" step="0.01" value="${DEFAULT_ALPHA}" />
        <div class="range-labels"><span>透過</span><span>不透明</span></div>
        <input id="alpha-number" class="alpha-number" type="number" min="0.01" max="1" step="0.01" value="${DEFAULT_ALPHA}" aria-label="アルファ値" />

        <button id="sample-button" class="text-button" type="button">サンプルを読み込む <span>↗</span></button>
        <label class="save-settings">
          <input id="save-settings" type="checkbox" />
          <span>最新の設定を保存</span>
        </label>
      </aside>

      <section class="input-panel panel">
        <div class="panel-heading">
          <span class="step">02</span>
          <div>
            <h2>色を見つける</h2>
            <p>テキスト内の色を検出</p>
          </div>
        </div>
        <label class="field-label" for="source">色文字列</label>
        <textarea id="source" spellcheck="false" placeholder="#ff6b6b&#10;rgb(0 120 255)&#10;hsl(8 82% 68%)">${DEFAULT_INPUT}</textarea>
        <div class="textarea-footer">
          <span>1 行 1 色、または文章中の色を入力</span>
          <span id="character-count">0文字</span>
        </div>
        <div class="supported-formats">
          <span>対応形式</span>
          <code>HEX</code><code>RGB</code><code>HSL</code><code>HWB</code>
        </div>
      </section>
    </section>

    <section class="results-section" aria-live="polite">
      <div class="results-heading">
        <div>
          <h2>変換結果</h2>
          <p>入力内容を保ったまま、色だけを置き換えます。</p>
        </div>
        <div class="result-meta">
          <span id="result-count">0件</span>
          <button id="copy-all" class="copy-all" type="button" disabled>すべてコピー</button>
        </div>
      </div>
      <div id="results" class="results-grid"></div>

      <section id="errors-section" class="errors-section" hidden>
        <div class="errors-heading">
          <div>
            <h3>変換できなかった箇所</h3>
          </div>
          <span class="error-count"><span>失敗件数</span><span id="error-count">0件</span></span>
        </div>
        <div id="errors" class="errors-list"></div>
      </section>
    </section>

  </main>
`;

const backgroundInput = getElement<HTMLInputElement>("background");
const backgroundPicker = getElement<HTMLInputElement>("background-picker");
const backgroundError = getElement<HTMLParagraphElement>("background-error");
const alphaInput = getElement<HTMLInputElement>("alpha");
const alphaNumber = getElement<HTMLInputElement>("alpha-number");
const alphaOutput = getElement<HTMLOutputElement>("alpha-output");
const sourceInput = getElement<HTMLTextAreaElement>("source");
const saveSettingsInput = getElement<HTMLInputElement>("save-settings");
const characterCount = getElement<HTMLSpanElement>("character-count");
const resultCount = getElement<HTMLSpanElement>("result-count");
const results = getElement<HTMLDivElement>("results");
const themeToggle = getElement<HTMLButtonElement>("theme-toggle");
const themeColor = document.querySelector<HTMLMetaElement>("meta[name='theme-color']");
const errorsSection = getElement<HTMLElement>("errors-section");
const errors = getElement<HTMLDivElement>("errors");
const errorCount = getElement<HTMLSpanElement>("error-count");
const copyAllButton = getElement<HTMLButtonElement>("copy-all");
const sampleButton = getElement<HTMLButtonElement>("sample-button");

const savedSettings = readStoredSettings();

if (savedSettings) {
  backgroundInput.value = savedSettings.background;
  alphaInput.value = String(savedSettings.alpha);
  alphaNumber.value = String(savedSettings.alpha);
  sourceInput.value = savedSettings.source;
  saveSettingsInput.checked = true;

  try {
    backgroundPicker.value = toHex(parseColor(savedSettings.background));
  } catch {
    // Invalid stored settings are handled by the regular background validation.
  }
}

let latestOutputText = "";
const systemDarkMode = window.matchMedia("(prefers-color-scheme: dark)");
let selectedTheme = getStoredTheme();

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);

  if (!element) {
    throw new Error(`要素 #${id} が見つかりません。`);
  }

  return element as T;
}

function getStoredTheme(): "light" | "dark" | null {
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  return stored === "light" || stored === "dark" ? stored : null;
}

function readStoredSettings(): SavedSettings | null {
  const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);

  if (!raw) {
    return null;
  }

  try {
    const stored = JSON.parse(raw) as Partial<SavedSettings>;

    if (
      typeof stored.background !== "string" ||
      typeof stored.source !== "string" ||
      typeof stored.alpha !== "number" ||
      !Number.isFinite(stored.alpha) ||
      stored.alpha <= 0 ||
      stored.alpha > 1
    ) {
      return null;
    }

    return {
      background: stored.background,
      alpha: stored.alpha,
      source: stored.source,
    };
  } catch {
    return null;
  }
}

function persistSettings(): void {
  if (!saveSettingsInput.checked) {
    return;
  }

  try {
    parseColor(backgroundInput.value.trim());
    window.localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        background: backgroundInput.value.trim(),
        alpha: getAlpha(),
        source: sourceInput.value,
      } satisfies SavedSettings),
    );
  } catch {
    // Do not replace the last valid saved settings with an incomplete color.
  }
}

function applyTheme(): void {
  if (selectedTheme) {
    document.documentElement.dataset.theme = selectedTheme;
  } else {
    delete document.documentElement.dataset.theme;
  }

  const isDark = selectedTheme === "dark" || (selectedTheme === null && systemDarkMode.matches);
  themeToggle.textContent = isDark ? "ライトモード" : "ダークモード";
  themeToggle.setAttribute("aria-pressed", String(isDark));
  themeColor?.setAttribute("content", isDark ? "#242421" : "#f3f3ef");
}

function getAlpha(): number {
  const parsed = Number(alphaInput.value);
  return Number.isFinite(parsed) ? parsed : DEFAULT_ALPHA;
}

function render(): void {
  const alpha = getAlpha();
  alphaOutput.value = formatAlpha(alpha);
  alphaOutput.textContent = `${Math.round(alpha * 100)}%`;
  characterCount.textContent = `${sourceInput.value.length.toLocaleString("ja-JP")}文字`;

  let background: Rgb;

  try {
    background = parseColor(backgroundInput.value.trim());
    backgroundError.textContent = "";
  } catch {
    backgroundError.textContent = "背景色を解析できません。HEX、RGB、HSL、色名などを入力してください。";
    renderResults(sourceInput.value, [], "背景色を直してから変換できます。");
    return;
  }

  const matches = findColorMatches(sourceInput.value);
  const converted = matches.map((match) => ({
    match,
    result: convertColor(match.source, background, alpha),
  }));
  renderResults(sourceInput.value, converted);
}

type Conversion = {
  readonly match: ColorMatch;
  readonly result: ColorResult;
};

function renderResults(source: string, items: Conversion[], emptyMessage?: string): void {
  const convertedItems = items.filter(({ result }) => result.output);
  const failedItems = items.filter(({ result }) => !result.output);
  const output = buildOutput(source, items);
  latestOutputText = output.text;
  resultCount.textContent = items.length === 0
    ? "0件"
    : `${convertedItems.length}/${items.length}件を変換`;
  copyAllButton.disabled = source.length === 0;

  if (!source) {
    results.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">＋</span>
        <p>${emptyMessage ?? "色文字列を入力すると、ここに結果が現れます。"}</p>
        <span>例: #ff6b6b / rgb(0 120 255) / hsl(8 82% 68%)</span>
      </div>
    `;
  } else {
    results.innerHTML = `
      ${items.length === 0 ? `<div class="output-note">${escapeHtml(emptyMessage ?? "解析できる色がありません。")}</div>` : ""}
      <pre class="output-text">${output.html}</pre>
    `;
  }

  renderErrors(failedItems);
}

function buildOutput(source: string, items: Conversion[]): { html: string; text: string } {
  let html = "";
  let text = "";
  let cursor = 0;
  let failureIndex = 0;

  for (const { match, result } of items) {
    if (match.start < cursor) {
      continue;
    }

    const before = source.slice(cursor, match.start);
    const replacement = result.output ?? match.source;
    html += escapeHtml(before);
    text += before;

    if (result.output) {
      html += `<mark class="converted-token" title="${escapeHtml(match.source)} → ${escapeHtml(result.output)}">${escapeHtml(replacement)}</mark>`;
    } else {
      const errorId = `conversion-error-${failureIndex}`;
      const label = `${match.line}行目の変換できなかった色 ${match.source}`;
      html += `<mark class="unchanged-token" data-error-target="${errorId}" role="button" tabindex="0" aria-label="${escapeHtml(label)}" title="クリックして詳細へ移動">${escapeHtml(replacement)}</mark>`;
      failureIndex += 1;
    }
    text += replacement;
    cursor = match.end;
  }

  const remaining = source.slice(cursor);
  html += escapeHtml(remaining);
  text += remaining;
  return { html, text };
}

function renderErrors(items: Conversion[]): void {
  errorCount.textContent = `${items.length}件`;
  errorsSection.hidden = items.length === 0;
  errors.innerHTML = `
    <div class="errors-list-header" aria-hidden="true">
      <span>行数</span>
      <span>色コード</span>
      <span>コメント</span>
    </div>
    ${items.map(({ match, result }, index) => `
      <article id="conversion-error-${index}" class="error-item" tabindex="-1">
        <span class="error-line">${match.line}行目</span>
        <code>${escapeHtml(match.source)}</code>
        <span class="error-recommendation">必要なアルファ値: <strong>${result.minimumAlpha} 以上</strong></span>
      </article>
    `).join("")}
  `;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>'"]/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      '"': "&quot;",
    };
    return entities[character] ?? character;
  });
}

function syncAlpha(value: string): void {
  const parsed = Number(value);
  const normalized = Number.isFinite(parsed) ? Math.min(1, Math.max(0.01, parsed)) : DEFAULT_ALPHA;
  alphaInput.value = String(normalized);
  alphaNumber.value = String(normalized);
  render();
  persistSettings();
}

backgroundInput.addEventListener("input", () => {
  try {
    const hex = toHex(parseColor(backgroundInput.value.trim()));
    backgroundPicker.value = hex;
  } catch {
    // The text field can temporarily contain an incomplete value while typing.
  }
  render();
  persistSettings();
});

backgroundPicker.addEventListener("input", () => {
  backgroundInput.value = backgroundPicker.value;
  render();
  persistSettings();
});

themeToggle.addEventListener("click", () => {
  const isDark = selectedTheme === "dark" || (selectedTheme === null && systemDarkMode.matches);
  selectedTheme = isDark ? "light" : "dark";
  window.localStorage.setItem(THEME_STORAGE_KEY, selectedTheme);
  applyTheme();
});

systemDarkMode.addEventListener("change", () => {
  if (selectedTheme === null) {
    applyTheme();
  }
});

alphaInput.addEventListener("input", () => syncAlpha(alphaInput.value));
alphaNumber.addEventListener("input", () => syncAlpha(alphaNumber.value));
sourceInput.addEventListener("input", () => {
  render();
  persistSettings();
});

saveSettingsInput.addEventListener("change", () => {
  if (saveSettingsInput.checked) {
    persistSettings();
  } else {
    window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
  }
});

results.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) {
    return;
  }

  const target = event.target.closest<HTMLElement>("[data-error-target]");
  const errorId = target?.dataset.errorTarget;

  if (errorId) {
    focusConversionError(errorId);
  }
});

results.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") {
    return;
  }

  if (!(event.target instanceof Element)) {
    return;
  }

  const target = event.target.closest<HTMLElement>("[data-error-target]");
  const errorId = target?.dataset.errorTarget;

  if (errorId) {
    event.preventDefault();
    focusConversionError(errorId);
  }
});

function focusConversionError(errorId: string): void {
  const error = document.getElementById(errorId);

  if (!error) {
    return;
  }

  error.scrollIntoView({ behavior: "smooth", block: "center" });
  error.focus({ preventScroll: true });
}

sampleButton.addEventListener("click", () => {
  backgroundInput.value = DEFAULT_BACKGROUND;
  backgroundPicker.value = DEFAULT_BACKGROUND;
  sourceInput.value = DEFAULT_INPUT;
  syncAlpha(String(DEFAULT_ALPHA));
});

copyAllButton.addEventListener("click", async () => {
  await copyText(latestOutputText, copyAllButton);
});

async function copyText(value: string, button: HTMLButtonElement): Promise<void> {
  try {
    await navigator.clipboard.writeText(value);
    const original = button.textContent;
    button.textContent = "COPIED";
    window.setTimeout(() => {
      button.textContent = original;
    }, 1200);
  } catch {
    button.textContent = "COPY FAILED";
    window.setTimeout(() => {
      button.textContent = "COPY";
    }, 1200);
  }
}

render();
applyTheme();
