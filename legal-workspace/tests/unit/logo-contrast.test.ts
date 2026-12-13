/**
 * The Legal Workspaces mark must stay visible on both of its grounds in both
 * themes. The logo is rendered and its colours are read from the tokens in
 * app/globals.css, so a changed class or token is caught here.
 *
 * WCAG exempts logos from contrast requirements. The product applies the
 * WCAG 2.2 non-text minimum (3:1, success criterion 1.4.11) as its own floor.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Logo } from "../../components/ui/logo";

const MINIMUM_CONTRAST = 3;
const css = readFileSync(
  new URL("../../app/globals.css", import.meta.url),
  "utf8",
);

function lwTokens(block: string): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const [, name, value] of block.matchAll(
    /--lw-([a-z0-9-]+):\s*(#[0-9a-f]{6})\s*;/gi,
  )) {
    if (name !== undefined && value !== undefined) tokens.set(name, value);
  }
  return tokens;
}

const darkStart = css.indexOf("@media (prefers-color-scheme: dark)");
const themeStart = css.indexOf("@theme");
assert.ok(
  darkStart > 0 && themeStart > darkStart,
  "globals.css layout changed",
);
const light = lwTokens(css.slice(0, darkStart));
const dark = new Map([...light, ...lwTokens(css.slice(darkStart, themeStart))]);

// Tailwind colour names (fill-ink, bg-paper) to the --lw-* token behind them.
const tokenForColour = new Map<string, string>();
for (const [, colour, token] of css.matchAll(
  /--color-([a-z0-9-]+):\s*var\(--lw-([a-z0-9-]+)\)/g,
)) {
  if (colour !== undefined && token !== undefined)
    tokenForColour.set(colour, token);
}

function hex(colour: string, theme: ReadonlyMap<string, string>): string {
  const token = tokenForColour.get(colour);
  const value = token === undefined ? undefined : theme.get(token);
  if (value === undefined)
    throw new Error(`no colour token behind "${colour}"`);
  return value;
}

function luminance(value: string): number {
  const channels = [1, 3, 5].map((start) => {
    const c = Number.parseInt(value.slice(start, start + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const [r = 0, g = 0, b = 0] = channels;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((high ?? 0) + 0.05) / ((low ?? 0) + 0.05);
}

function renderedFills(onBrand: boolean): string[] {
  const svg = renderToStaticMarkup(createElement(Logo, { size: 32, onBrand }));
  return [...svg.matchAll(/class="fill-([a-z0-9-]+)"/g)].flatMap(
    ([, colour]) => (colour === undefined ? [] : [colour]),
  );
}

const THEMES = [
  ["light", light],
  ["dark", dark],
] as const;
const PLACEMENTS = [
  { where: "on the page", onBrand: false, ground: "paper" },
  { where: "on the brand panel", onBrand: true, ground: "brand" },
] as const;

for (const { where, onBrand, ground } of PLACEMENTS) {
  for (const [themeName, theme] of THEMES) {
    test(`${where}, ${themeName} theme: every part of the logo stands out`, () => {
      const fills = renderedFills(onBrand);
      assert.equal(fills.length, 4, "the logo should have four parts");
      const background = hex(ground, theme);
      for (const fill of fills) {
        const foreground = hex(fill, theme);
        const ratio = contrast(foreground, background);
        assert.ok(
          ratio >= MINIMUM_CONTRAST,
          `fill-${fill} (${foreground}) on ${ground} (${background}) is ${ratio.toFixed(2)}:1, below ${MINIMUM_CONTRAST}:1`,
        );
      }
    });
  }
}
