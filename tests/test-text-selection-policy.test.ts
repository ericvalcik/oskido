#!/usr/bin/env bun

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const INDEX_CSS = readFileSync(join(import.meta.dir, "../src/index.css"), "utf8");
describe("text selection policy (CSS)", () => {
  test("denies selection globally in base layer", () => {
    expect(INDEX_CSS).toMatch(/@layer base[\s\S]*\* \{[\s\S]*user-select: none/);
  });

  test("enables selection for form controls and contenteditable", () => {
    expect(INDEX_CSS).toContain('[contenteditable="true"]');
    expect(INDEX_CSS).toMatch(/textarea,[\s\S]*user-select: text/);
  });

  test("hardens title bars and other drag areas against text selection", () => {
    expect(INDEX_CSS).toMatch(
      /\.draggable-area \{[^}]*user-select: none !important/
    );
  });

  test("hardens resize handles against text selection", () => {
    expect(INDEX_CSS).toMatch(
      /\.resize-handle \{[\s\S]*user-select: none !important/
    );
  });

});
