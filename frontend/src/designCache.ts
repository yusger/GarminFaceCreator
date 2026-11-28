import { contextIdentity } from "./localIdentity";
import { DESIGN_PROMPT_VERSION } from "./aiRequestHistory";
import { capabilityVersion } from "./capabilities";
import { sourceContractVersion } from "./sourceAdapters";
import { GENERATION_FIELD_CONTRACT_VERSION } from "./generationFields";
import { layoutIntentPayload } from "./layoutIntent";
import {
  designPayload,
  type DesignChoices,
  type DesignReference,
  type DesignNormalization,
} from "./aiDesign";
import type { Profile } from "./domain";
import type { BackgroundChoice } from "./background";
import type { DesignRepairChange } from "./designRepair";
import type { DesignTask } from "./designTask";
export type CachedDesign = {
  id: string;
  identity: string;
  at: number;
  version: "gfc-design-cache-v1";
  error?: string;
  losses?: import("./designDrafts").DesignDraft["losses"];
  history?: import("./designDrafts").DesignDraft["history"];
  originalRaw: string;
  currentRaw: string;
  normalizations: DesignNormalization[];
  repair: {
    rounds: number;
    changes: DesignRepairChange[];
    responses: string[];
  };
  task: DesignTask;
};
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.entries(v)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonical(v)]),
    );
  return v;
}
export function designCacheIdentity(
  profile: Profile,
  choices: DesignChoices,
  refs: DesignReference[],
  background: BackgroundChoice,
): string {
  const {
    key: _key,
    remember: _remember,
    name: _name,
    id: _id,
    ...safeProfile
  } = profile;
  const scrub = (s: string) =>
    profile.key ? s.replaceAll(profile.key, "[REDACTED]") : s;
  // Exact canonical identity includes resource bytes. A short non-security hash is
  // only a bucket ID: hits ALWAYS compare this entire string, including resources.
  return JSON.stringify(
    canonical({
      prompt: DESIGN_PROMPT_VERSION,
      capabilityVersion,
      sourceContractVersion,
      fieldContract: GENERATION_FIELD_CONTRACT_VERSION,
      profile: safeProfile,
      payload:
        choices.layoutMode === "intent"
          ? layoutIntentPayload(
              { ...choices, instruction: scrub(choices.instruction) },
              refs,
            )
          : designPayload(
              { ...choices, instruction: scrub(choices.instruction) },
              refs,
            ),
      refs: refs.map((r) => ({ ...r, name: scrub(r.name) })),
      background,
    }),
  );
}
async function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("gfc-design-results", 2);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains("results"))
        r.result.createObjectStore("results", { keyPath: "id" });
      if (!r.result.objectStoreNames.contains("runs"))
        r.result.createObjectStore("runs", { keyPath: "id" });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function putDesignCache(
  identity: string,
  value: Omit<CachedDesign, "id" | "identity" | "at" | "version">,
) {
  const record: CachedDesign = {
    ...value,
    id: contextIdentity(identity),
    identity,
    at: Date.now(),
    version: "gfc-design-cache-v1",
  };
  if (
    new TextEncoder().encode(JSON.stringify(record)).length >
    24 * 1024 * 1024
  )
    throw Error("设计缓存超过24MB，当前设计保留，可下载备份");
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["results", "runs"], "readwrite"),
        store = tx.objectStore("results"),
        request = store.getAll();
      request.onsuccess = () => {
        const items = (request.result as CachedDesign[])
          .filter((r) => r.id !== record.id)
          .sort((a, b) => b.at - a.at);
        let bytes = new TextEncoder().encode(JSON.stringify(record)).length;
        const kept: CachedDesign[] = [];
        for (const item of items) {
          const size = new TextEncoder().encode(JSON.stringify(item)).length;
          if (kept.length < 4 && bytes + size <= 48 * 1024 * 1024) {
            kept.push(item);
            bytes += size;
          } else store.delete(item.id);
        }
        store.put(record);
        const { identity: _identity, ...audit } = record;
        tx.objectStore("runs").put({
          ...audit,
          id: record.task.id,
          cacheBucket: record.id,
        });
      };
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () =>
        reject(tx.error || Error("写入设计缓存失败"));
    });
  } finally {
    db.close();
  }
}
export async function findDesignCache(
  identity: string,
): Promise<CachedDesign | null> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("results"),
        r = tx.objectStore("results").get(contextIdentity(identity));
      r.onsuccess = () => {
        const v = r.result as CachedDesign | undefined;
        resolve(
          v?.version === "gfc-design-cache-v1" && v.identity === identity
            ? v
            : null,
        );
      };
      r.onerror = () => reject(r.error);
    });
  } finally {
    db.close();
  }
}

export async function readDesignRuns() {
  const db = await open();
  try {
    return await new Promise<unknown[]>((resolve, reject) => {
      const r = db.transaction("runs").objectStore("runs").getAll();
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  } finally {
    db.close();
  }
}
