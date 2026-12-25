import type { SpotlightResult } from "@/hooks/useSpotlightSearch";

const SECTION_TYPE_ORDER: SpotlightResult["type"][] = [
  "app",
  "document",
  "image",
  "setting",
];

export function getSectionKey(type: SpotlightResult["type"]): string {
  const map: Record<SpotlightResult["type"], string> = {
    app: "spotlight.sections.apps",
    document: "spotlight.sections.documents",
    image: "spotlight.sections.images",
    setting: "spotlight.sections.settings",
  };
  return map[type];
}

export function getSpotlightPrefetchAppId(
  result: SpotlightResult | undefined
): string | null {
  if (!result) return null;
  switch (result.type) {
    case "app":
      return result.id.startsWith("app-") ? result.id.slice(4) : null;
    case "document":
      return "finder";
    case "image":
      return "image-viewer";
    case "setting":
      return "control-panels";
  }
}

export type GroupedSpotlightResult = SpotlightResult & { globalIndex: number };

type SpotlightResultGroup = {
  type: SpotlightResult["type"];
  items: GroupedSpotlightResult[];
};

export function buildGroupedResults(
  results: SpotlightResult[]
): SpotlightResultGroup[] {
  const groups: SpotlightResultGroup[] = [];

  for (const type of SECTION_TYPE_ORDER) {
    const items = results.reduce<GroupedSpotlightResult[]>((acc, result) => {
      if (result.type === type) {
        acc.push({ ...result, globalIndex: 0 });
      }
      return acc;
    }, []);
    if (items.length > 0) {
      groups.push({ type, items });
    }
  }
  let idx = 0;
  for (const group of groups) {
    for (const item of group.items) {
      item.globalIndex = idx++;
    }
  }
  return groups;
}
