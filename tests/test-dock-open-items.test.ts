#!/usr/bin/env bun

import { describe, expect, test } from "bun:test";
import type { AppId } from "../src/config/appRegistry";
import type { AppInstance } from "../src/stores/useAppStore";
import { computeDockOpenItems } from "../src/components/layout/dock/dockOpenList";
import { computeDockPinnedItems } from "../src/components/layout/dock/dockPinnedList";

// Apps the fake registry knows about for these tests.
const KNOWN_APPS = new Set<string>([
  "finder",
  "image-viewer",
  "control-panels",
]);
const isValidAppId = (appId: AppId) => KNOWN_APPS.has(appId);

function makeInstance(overrides: Partial<AppInstance>): AppInstance {
  return {
    instanceId: overrides.instanceId ?? "i-default",
    appId: (overrides.appId ?? "image-viewer") as AppId,
    isOpen: overrides.isOpen ?? true,
    createdAt: overrides.createdAt ?? 0,
    ...overrides,
  } as AppInstance;
}

function toRecord(instances: AppInstance[]): Record<string, AppInstance> {
  return Object.fromEntries(instances.map((i) => [i.instanceId, i]));
}

describe("computeDockOpenItems", () => {
  test("returns one entry per open app, sorted by createdAt", () => {
    const instances = toRecord([
      makeInstance({ instanceId: "a", appId: "control-panels", createdAt: 200 }),
      makeInstance({ instanceId: "b", appId: "image-viewer", createdAt: 100 }),
    ]);

    const result = computeDockOpenItems(instances, [], isValidAppId);

    expect(result.map((i) => i.appId)).toEqual(["image-viewer", "control-panels"]);
    expect(result.every((i) => i.type === "app")).toBe(true);
  });

  test("excludes closed instances", () => {
    const instances = toRecord([
      makeInstance({ instanceId: "a", appId: "image-viewer", isOpen: false }),
    ]);

    expect(computeDockOpenItems(instances, [], isValidAppId)).toEqual([]);
  });

  test("excludes pinned apps so they are not duplicated", () => {
    const instances = toRecord([
      makeInstance({ instanceId: "a", appId: "image-viewer", createdAt: 1 }),
      makeInstance({ instanceId: "b", appId: "control-panels", createdAt: 2 }),
    ]);

    const result = computeDockOpenItems(
      instances,
      ["image-viewer" as AppId],
      isValidAppId
    );

    expect(result.map((i) => i.appId)).toEqual(["control-panels"]);
  });

  test("accepts pinned ids as a Set", () => {
    const instances = toRecord([
      makeInstance({ instanceId: "a", appId: "image-viewer", createdAt: 1 }),
    ]);

    const result = computeDockOpenItems(
      instances,
      new Set<AppId>(["image-viewer" as AppId]),
      isValidAppId
    );

    expect(result).toEqual([]);
  });

  test("emits one entry for an app with several windows", () => {
    const instances = toRecord([
      makeInstance({ instanceId: "a", appId: "image-viewer", createdAt: 10 }),
      makeInstance({ instanceId: "b", appId: "finder", createdAt: 15 }),
      makeInstance({ instanceId: "c", appId: "image-viewer", createdAt: 20 }),
    ]);

    expect(computeDockOpenItems(instances, [], isValidAppId)).toEqual([
      { type: "app", appId: "image-viewer", sortKey: 10 },
      { type: "app", appId: "finder", sortKey: 15 },
    ]);
  });

  // Regression: stale/unknown app ids (e.g. from old localStorage) must not become a dock slot — they previously threw in
  // getAppIconPath / rendered an empty slot.
  test("drops open instances whose app id is unknown (no empty slot)", () => {
    const instances = toRecord([
      makeInstance({ instanceId: "a", appId: "image-viewer", createdAt: 1 }),
      makeInstance({
        instanceId: "ghost",
        appId: "removed-legacy-app" as AppId,
        createdAt: 2,
      }),
    ]);

    const result = computeDockOpenItems(instances, [], isValidAppId);

    expect(result.map((i) => i.appId)).toEqual(["image-viewer"]);
  });
});

describe("computeDockPinnedItems", () => {
  test("drops pins of removed apps and pinned files of older builds", () => {
    // Older builds could also pin files, which today's DockItem type excludes.
    const saved = JSON.parse(`[
      { "type": "app", "id": "finder" },
      { "type": "app", "id": "textedit" },
      { "type": "file", "id": "custom-applet", "path": "/Desktop/Custom.app" }
    ]`);

    expect(computeDockPinnedItems(saved)).toEqual([
      { type: "app", id: "finder" },
    ]);
  });

  test("deduplicates pinned apps and keeps their order", () => {
    expect(
      computeDockPinnedItems([
        { type: "app", id: "finder" },
        { type: "app", id: "control-panels" },
        { type: "app", id: "image-viewer" },
        { type: "app", id: "control-panels" },
      ])
    ).toEqual([
      { type: "app", id: "finder" },
      { type: "app", id: "control-panels" },
      { type: "app", id: "image-viewer" },
    ]);
  });
});
