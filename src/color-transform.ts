import Color from "color";

export type Rgb = {
  readonly r: number;
  readonly g: number;
  readonly b: number;
};

export type ColorResult = {
  readonly source: string;
  readonly target: Rgb;
  readonly targetHex: string;
  readonly foreground?: Rgb;
  readonly output?: string;
  readonly composited?: Rgb;
  readonly minimumAlpha?: string;
  readonly error?: string;
};

export type ColorMatch = {
  readonly source: string;
  readonly start: number;
  readonly end: number;
  readonly line: number;
};

const EPSILON = 1e-9;
const CHANNEL_NAMES: Record<keyof Rgb, string> = {
  r: "red",
  g: "green",
  b: "blue",
};
const COLOR_CANDIDATE_PATTERN =
  /#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})\b|(?:rgba?|hsla?|hsva?|hwb|cmyk|lab|lch|oklab|oklch|color)\([^()\r\n]*\)/gi;

/** Parses every CSS color format supported by the color package into RGB. */
export function parseColor(input: string): Rgb {
  const channels = Color(input).rgb().array();

  return {
    r: clampAndRound(channels[0] ?? 0),
    g: clampAndRound(channels[1] ?? 0),
    b: clampAndRound(channels[2] ?? 0),
  };
}

export function toHex({ r, g, b }: Rgb): string {
  const channel = (value: number): string => value.toString(16).padStart(2, "0");

  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

/** Finds parseable color strings and their exact positions in the input. */
export function findColorMatches(text: string): ColorMatch[] {
  const matches: ColorMatch[] = [];
  const lines = text.split(/\r?\n/);
  let lineStart = 0;

  for (const [lineIndex, line] of lines.entries()) {
    const value = line.trim();
    const valueStart = lineStart + line.length - line.trimStart().length;

    if (value) {
      if (isExplicitColor(value) && canParse(value)) {
        matches.push({
          source: value,
          start: valueStart,
          end: valueStart + value.length,
          line: lineIndex + 1,
        });
      } else {
        // Only explicit color syntax is considered; bare color names are ignored.
        COLOR_CANDIDATE_PATTERN.lastIndex = 0;
        for (const piece of value.matchAll(COLOR_CANDIDATE_PATTERN)) {
          const source = piece[0];

          if (canParse(source)) {
            const start = valueStart + (piece.index ?? 0);
            matches.push({
              source,
              start,
              end: start + source.length,
              line: lineIndex + 1,
            });
          }
        }
      }
    }

    lineStart += line.length;
    if (lineStart < text.length) {
      lineStart += text[lineStart] === "\r" ? 2 : 1;
    }
  }

  return matches;
}

function isExplicitColor(value: string): boolean {
  COLOR_CANDIDATE_PATTERN.lastIndex = 0;
  return COLOR_CANDIDATE_PATTERN.exec(value)?.[0] === value;
}

export function convertColor(source: string, background: Rgb, alpha: number): ColorResult {
  const target = parseColor(source);
  const targetHex = toHex(target);

  try {
    const foreground = deriveForeground(background, target, alpha);
    const composited = composite(foreground, background, alpha);

    return {
      source,
      target,
      targetHex,
      foreground,
      composited,
      output: toAlphaColor(foreground, alpha),
    };
  } catch (error) {
    return {
      source,
      target,
      targetHex,
      error: error instanceof Error ? error.message : String(error),
      minimumAlpha: formatMinimumAlpha(background, target),
    };
  }
}

function canParse(value: string): boolean {
  try {
    parseColor(value);
    return true;
  } catch {
    return false;
  }
}

function deriveForeground(background: Rgb, target: Rgb, alpha: number): Rgb {
  const raw = {
    r: deriveChannel(background.r, target.r, alpha),
    g: deriveChannel(background.g, target.g, alpha),
    b: deriveChannel(background.b, target.b, alpha),
  };

  const outOfRange = (Object.entries(raw) as [keyof Rgb, number][]).filter(
    ([, value]) => value < -EPSILON || value > 255 + EPSILON,
  );

  if (outOfRange.length > 0) {
    const detail = outOfRange
      .map(([channel, value]) => `${CHANNEL_NAMES[channel]}: ${round1(value)}`)
      .join(", ");

    throw new Error(
      `このアルファ値では前景色のチャンネルが範囲外になります (${detail})。`,
    );
  }

  return {
    r: clampAndRound(raw.r),
    g: clampAndRound(raw.g),
    b: clampAndRound(raw.b),
  };
}

function deriveChannel(background: number, target: number, alpha: number): number {
  return (target - (1 - alpha) * background) / alpha;
}

function minimumAlpha(background: Rgb, target: Rgb): number {
  let minimum = 0;

  for (const key of ["r", "g", "b"] as const) {
    const b = background[key];
    const c = target[key];

    if (c > b && b < 255) {
      minimum = Math.max(minimum, (c - b) / (255 - b));
    } else if (c < b && b > 0) {
      minimum = Math.max(minimum, (b - c) / b);
    }
  }

  return minimum;
}

function formatMinimumAlpha(background: Rgb, target: Rgb): string {
  return String(Math.ceil(minimumAlpha(background, target) * 10000) / 10000);
}

function composite(foreground: Rgb, background: Rgb, alpha: number): Rgb {
  return {
    r: compositeChannel(foreground.r, background.r, alpha),
    g: compositeChannel(foreground.g, background.g, alpha),
    b: compositeChannel(foreground.b, background.b, alpha),
  };
}

function compositeChannel(foreground: number, background: number, alpha: number): number {
  return Math.round(alpha * foreground + (1 - alpha) * background);
}

function toAlphaColor({ r, g, b }: Rgb, alpha: number): string {
  return `rgb(${r} ${g} ${b} / ${formatAlpha(alpha)})`;
}

export function formatAlpha(alpha: number): string {
  return String(Number(alpha.toFixed(4)));
}

function clampAndRound(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
