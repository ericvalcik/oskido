import {
  MAX_DYNAMIC_RESULTS_PER_TYPE,
  type SpotlightSearchSnapshot,
  type SpotlightWorkerMessage,
  type SpotlightWorkerResponse,
  type SpotlightWorkerResultPayload,
} from "./spotlightSearch.shared";

type IndexedEntry = {
  searchText: string;
  result: SpotlightWorkerResultPayload;
};

const FOLDERS = [
  { type: "document", folder: "/Documents/" },
  { type: "image", folder: "/Images/" },
] as const;

let currentIndex: IndexedEntry[][] = [];

const buildIndex = (snapshot: SpotlightSearchSnapshot): IndexedEntry[][] => {
  const files = Object.values(snapshot.items).filter(
    (item) => item.status === "active" && !item.isDirectory
  );

  return FOLDERS.map(({ type, folder }) =>
    files
      .filter((item) => item.path.startsWith(folder))
      .map((item) => ({
        searchText: `${item.name}\n${item.path}`.toLowerCase(),
        result: {
          id: `${type}-${item.path}`,
          type,
          title: item.name,
          path: item.path,
        },
      }))
  );
};

const queryIndex = (query: string): SpotlightWorkerResultPayload[] => {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return [];

  return currentIndex.flatMap((entries) =>
    entries
      .filter((entry) => entry.searchText.includes(normalizedQuery))
      .slice(0, MAX_DYNAMIC_RESULTS_PER_TYPE)
      .map((entry) => entry.result)
  );
};

self.onmessage = (event: MessageEvent<SpotlightWorkerMessage>) => {
  const message = event.data;

  if (message.type === "index") {
    currentIndex = buildIndex(message.snapshot);
    return;
  }

  if (message.type === "query") {
    const response: SpotlightWorkerResponse = {
      type: "query-result",
      requestId: message.requestId,
      results: queryIndex(message.query),
    };

    self.postMessage(response);
  }
};
