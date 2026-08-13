import "./style.css";
import en from "./locales/en.json";
import ja from "./locales/ja.json";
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
const LOCALE_STORAGE_KEY = "acl:locale";

type Locale = "ja" | "en";
type Messages = typeof en;

const locales: Record<Locale, Messages> = { en, ja };
let currentLocale: Locale = getInitialLocale();
const initialMessages = locales[currentLocale];

type SavedSettings = {
  readonly background: string;
  readonly alpha: number;
  readonly source: string;
};

function getInitialLocale(): Locale {
  const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);

  if (stored === "ja" || stored === "en") {
    return stored;
  }

  const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
  return languages.some((language) => language.toLowerCase().startsWith("ja")) ? "ja" : "en";
}

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("アプリの表示領域が見つかりません。");
}

app.innerHTML = `
  <main class="shell">
    <header class="hero">
      <div class="brand">
        <h1 id="app-name">${initialMessages.appName}</h1>
      </div>
      <p id="header-description" class="intro">${initialMessages.header.description}</p>
      <div class="header-actions">
        <label class="language-control" for="language-select">
          <span id="language-label">${initialMessages.header.language}</span>
          <select id="language-select">
            <option value="ja"${currentLocale === "ja" ? " selected" : ""}>${initialMessages.languageNames.ja}</option>
            <option value="en"${currentLocale === "en" ? " selected" : ""}>${initialMessages.languageNames.en}</option>
          </select>
        </label>
        <button id="theme-toggle" class="theme-toggle" type="button" aria-pressed="false">${initialMessages.header.themeDark}</button>
      </div>
    </header>

    <section class="workspace" aria-label="色の変換">
      <aside class="controls panel">
        <div class="panel-heading">
          <span class="step">01</span>
          <div>
            <h2 id="conditions-title">${initialMessages.conditions.title}</h2>
            <p id="conditions-subtitle">${initialMessages.conditions.subtitle}</p>
          </div>
        </div>

        <label id="background-label" class="field-label" for="background">${initialMessages.conditions.backgroundLabel}</label>
        <div class="background-input">
          <input id="background" type="text" value="${DEFAULT_BACKGROUND}" spellcheck="false" autocomplete="off" />
          <input id="background-picker" class="color-picker" type="color" value="#17212b" aria-label="背景色を選択" />
        </div>
        <p id="background-hint" class="field-hint">${initialMessages.conditions.backgroundHint}</p>
        <p class="field-error" id="background-error" role="alert"></p>

        <div class="alpha-heading">
          <label id="alpha-label" class="field-label" for="alpha">${initialMessages.conditions.alphaLabel}</label>
          <output id="alpha-output" for="alpha">65%</output>
        </div>
        <input id="alpha" type="range" min="0.01" max="1" step="0.01" value="${DEFAULT_ALPHA}" />
        <div class="range-labels"><span id="alpha-transparent">${initialMessages.conditions.transparent}</span><span id="alpha-opaque">${initialMessages.conditions.opaque}</span></div>
        <input id="alpha-number" class="alpha-number" type="number" min="0.01" max="1" step="0.01" value="${DEFAULT_ALPHA}" aria-label="アルファ値" />

        <button id="sample-button" class="text-button" type="button"><span id="sample-button-label">${initialMessages.conditions.sample}</span> <span>↗</span></button>
        <label class="save-settings">
          <input id="save-settings" type="checkbox" />
          <span id="save-settings-label">${initialMessages.conditions.saveSettings}</span>
        </label>
      </aside>

      <section class="input-panel panel">
        <div class="panel-heading">
          <span class="step">02</span>
          <div>
            <h2 id="input-title">${initialMessages.input.title}</h2>
            <p id="input-subtitle">${initialMessages.input.subtitle}</p>
          </div>
        </div>
        <label id="source-label" class="field-label" for="source">${initialMessages.input.label}</label>
        <textarea id="source" spellcheck="false" placeholder="#ff6b6b&#10;rgb(0 120 255)&#10;hsl(8 82% 68%)">${DEFAULT_INPUT}</textarea>
        <div class="textarea-footer">
          <span id="input-hint">${initialMessages.input.hint}</span>
          <span id="character-count">${initialMessages.input.characterCount.replace("{count}", "0")}</span>
        </div>
        <div class="supported-formats">
          <span id="supported-label">${initialMessages.input.supported}</span>
          <code>HEX</code><code>RGB</code><code>HSL</code><code>HWB</code>
        </div>
      </section>
    </section>

    <section class="results-section" aria-live="polite">
      <div class="results-heading">
        <div>
          <h2 id="results-title">${initialMessages.results.title}</h2>
          <p id="results-subtitle">${initialMessages.results.subtitle}</p>
        </div>
        <div class="result-meta">
          <span id="result-count">0件</span>
          <button id="copy-all" class="copy-all" type="button" disabled>${initialMessages.results.copyAll}</button>
        </div>
      </div>
      <div id="results" class="results-grid"></div>

      <section id="errors-section" class="errors-section" hidden>
        <div class="errors-heading">
          <div>
            <h3 id="errors-title">${initialMessages.errors.title}</h3>
          </div>
          <span class="error-count"><span id="error-count-label">${initialMessages.errors.countLabel}</span><span id="error-count">${initialMessages.errors.count.replace("{count}", "0")}</span></span>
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
const languageSelect = getElement<HTMLSelectElement>("language-select");
const languageLabel = getElement<HTMLSpanElement>("language-label");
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

function setText(id: string, value: string): void {
  getElement<HTMLElement>(id).textContent = value;
}

function interpolate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
}

function applyLocale(): void {
  const copy = locales[currentLocale];
  document.documentElement.lang = currentLocale;

  setText("app-name", copy.appName);
  setText("header-description", copy.header.description);
  setText("language-label", copy.header.language);
  setText("conditions-title", copy.conditions.title);
  setText("conditions-subtitle", copy.conditions.subtitle);
  setText("background-label", copy.conditions.backgroundLabel);
  setText("background-hint", copy.conditions.backgroundHint);
  setText("alpha-label", copy.conditions.alphaLabel);
  setText("alpha-transparent", copy.conditions.transparent);
  setText("alpha-opaque", copy.conditions.opaque);
  setText("sample-button-label", copy.conditions.sample);
  setText("save-settings-label", copy.conditions.saveSettings);
  setText("input-title", copy.input.title);
  setText("input-subtitle", copy.input.subtitle);
  setText("source-label", copy.input.label);
  setText("input-hint", copy.input.hint);
  setText("supported-label", copy.input.supported);
  setText("results-title", copy.results.title);
  setText("results-subtitle", copy.results.subtitle);
  setText("copy-all", copy.results.copyAll);
  setText("errors-title", copy.errors.title);
  setText("error-count-label", copy.errors.countLabel);
  setText("error-count", interpolate(copy.errors.count, { count: 0 }));
  setText("character-count", interpolate(copy.input.characterCount, { count: sourceInput.value.length.toLocaleString(currentLocale) }));

  languageSelect.value = currentLocale;
  languageSelect.options[0]!.textContent = copy.languageNames.ja;
  languageSelect.options[1]!.textContent = copy.languageNames.en;
  backgroundPicker.setAttribute("aria-label", copy.conditions.backgroundLabel);
  alphaNumber.setAttribute("aria-label", copy.conditions.alphaLabel);
  render();
  applyTheme();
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
  const copy = locales[currentLocale];
  themeToggle.textContent = isDark ? copy.header.themeLight : copy.header.themeDark;
  themeToggle.setAttribute("aria-pressed", String(isDark));
  themeColor?.setAttribute("content", isDark ? "#242421" : "#f3f3ef");
}

function getAlpha(): number {
  const parsed = Number(alphaInput.value);
  return Number.isFinite(parsed) ? parsed : DEFAULT_ALPHA;
}

function render(): void {
  const copy = locales[currentLocale];
  const alpha = getAlpha();
  alphaOutput.value = formatAlpha(alpha);
  alphaOutput.textContent = `${Math.round(alpha * 100)}%`;
  characterCount.textContent = interpolate(copy.input.characterCount, {
    count: sourceInput.value.length.toLocaleString(currentLocale),
  });

  let background: Rgb;

  try {
    background = parseColor(backgroundInput.value.trim());
    backgroundError.textContent = "";
  } catch {
    backgroundError.textContent = copy.conditions.backgroundError;
    renderResults(sourceInput.value, [], copy.results.backgroundError);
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
  const copy = locales[currentLocale];
  const convertedItems = items.filter(({ result }) => result.output);
  const failedItems = items.filter(({ result }) => !result.output);
  const output = buildOutput(source, items);
  latestOutputText = output.text;
  resultCount.textContent = items.length === 0
    ? copy.results.countEmpty
    : interpolate(copy.results.count, { converted: convertedItems.length, total: items.length });
  copyAllButton.disabled = source.length === 0;

  if (!source) {
    results.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">＋</span>
        <p>${emptyMessage ?? copy.results.empty}</p>
        <span>${copy.results.examples}</span>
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
  const copy = locales[currentLocale];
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
      const label = interpolate(copy.errors.markAria, { line: match.line, color: match.source });
      html += `<mark class="unchanged-token" data-error-target="${errorId}" role="button" tabindex="0" aria-label="${escapeHtml(label)}" title="${escapeHtml(copy.errors.markTitle)}">${escapeHtml(replacement)}</mark>`;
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
  const copy = locales[currentLocale];
  errorCount.textContent = interpolate(copy.errors.count, { count: items.length });
  errorsSection.hidden = items.length === 0;
  errors.innerHTML = `
    <div class="errors-list-header" aria-hidden="true">
      <span>${copy.errors.lineHeader}</span>
      <span>${copy.errors.colorHeader}</span>
      <span>${copy.errors.commentHeader}</span>
    </div>
    ${items.map(({ match, result }, index) => `
      <article id="conversion-error-${index}" class="error-item" tabindex="-1">
        <span class="error-line">${match.line}行目</span>
        <code>${escapeHtml(match.source)}</code>
        <span class="error-recommendation">${copy.errors.alpha} <strong>${result.minimumAlpha} ${copy.errors.alphaSuffix}</strong></span>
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

languageSelect.addEventListener("change", () => {
  const nextLocale = languageSelect.value;

  if (nextLocale !== "ja" && nextLocale !== "en") {
    return;
  }

  currentLocale = nextLocale;
  window.localStorage.setItem(LOCALE_STORAGE_KEY, currentLocale);
  applyLocale();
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
  const copy = locales[currentLocale];

  try {
    await navigator.clipboard.writeText(value);
    const original = button.textContent ?? copy.results.copyAll;
    button.textContent = copy.copy.copied;
    window.setTimeout(() => {
      button.textContent = original;
    }, 1200);
  } catch {
    button.textContent = copy.copy.failed;
    window.setTimeout(() => {
      button.textContent = copy.results.copyAll;
    }, 1200);
  }
}

applyLocale();
