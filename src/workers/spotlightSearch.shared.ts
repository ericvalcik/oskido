export const MAX_DYNAMIC_RESULTS_PER_TYPE = 4;

interface SpotlightSearchFileSnapshot {
  path: string;
  name: string;
  isDirectory: boolean;
  status: "active" | "trashed";
}

export interface SpotlightSearchSnapshot {
  items: Record<string, SpotlightSearchFileSnapshot>;
}

export interface SpotlightWorkerResultPayload {
  id: string;
  type: "document" | "image";
  title: string;
  path: string;
}

interface SpotlightIndexMessage {
  type: "index";
  snapshot: SpotlightSearchSnapshot;
}

interface SpotlightQueryMessage {
  type: "query";
  query: string;
  requestId: number;
}

export type SpotlightWorkerMessage =
  | SpotlightIndexMessage
  | SpotlightQueryMessage;

interface SpotlightQueryResultMessage {
  type: "query-result";
  requestId: number;
  results: SpotlightWorkerResultPayload[];
}

export type SpotlightWorkerResponse = SpotlightQueryResultMessage;
