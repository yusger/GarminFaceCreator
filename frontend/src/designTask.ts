import { uid } from "./domain";
export type DesignTask = {
  id: string;
  at: number;
  initial: number;
  repairs: number;
  cacheHits: number;
};
const KEY = "gfc-design-tasks-v1";
const read = (): DesignTask[] => {
  const v = JSON.parse(localStorage.getItem(KEY) || "[]");
  if (!Array.isArray(v)) throw Error("设计任务记录无效，请先导出请求历史");
  return v;
};
const write = (v: DesignTask[]) => localStorage.setItem(KEY, JSON.stringify(v));
export function startDesignTask(): DesignTask {
  const task = {
    id: uid(),
    at: Date.now(),
    initial: 0,
    repairs: 0,
    cacheHits: 0,
  };
  const previous = read();
  if (previous.length >= 200)
    throw Error(
      "设计任务记录已达200条，请导出后明确清理浏览器任务记录；不会自动重置旧预算",
    );
  write([...previous, task]);
  return task;
}
export function readDesignTask(id: string) {
  return read().find((t) => t.id === id);
}
// Reservations are persisted before the request. Cancellations and HTTP errors
// consume the reservation, while local field fixes never enter this path.
export async function reserveDesignRequest(
  id: string,
  kind: "initial" | "repair",
) {
  const metadata = read().find((t) => t.id === id);
  if (!metadata)
    throw Error("设计任务记录不存在，不能隐式重置请求预算；请明确新建生成任务");
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("gfc-design-budget", 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore("tasks", { keyPath: "id" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  let reserved: DesignTask;
  try {
    reserved = await new Promise<DesignTask>((resolve, reject) => {
      let failure: Error | undefined, next: DesignTask;
      const tx = db.transaction("tasks", "readwrite"),
        store = tx.objectStore("tasks"),
        r = store.get(id);
      r.onsuccess = () => {
        const existing = r.result as DesignTask | undefined;
        next = {
          ...metadata,
          initial: Math.max(metadata.initial, existing?.initial || 0),
          repairs: Math.max(metadata.repairs, existing?.repairs || 0),
        };
        if (
          kind === "initial"
            ? next.initial >= 1
            : next.initial !== 1 || next.repairs >= 2
        ) {
          failure = Error("一次设计最多首轮1次及主动局部修复2次");
          tx.abort();
          return;
        }
        if (kind === "initial") next.initial++;
        else next.repairs++;
        store.put(next);
      };
      tx.oncomplete = () => resolve(next);
      tx.onerror = tx.onabort = () =>
        reject(failure || tx.error || Error("请求预算记录失败，未调用模型"));
    });
  } finally {
    db.close();
  }
  // Mirror only after the atomic transaction, for immediate UI/cache summaries.
  const tasks = read();
  write(
    tasks.map((t) =>
      t.id === id
        ? {
            ...t,
            initial: Math.max(t.initial, reserved.initial),
            repairs: Math.max(t.repairs, reserved.repairs),
          }
        : t,
    ),
  );
  return reserved;
}
export function resumeDesignTask(snapshot: DesignTask): DesignTask {
  if (
    !snapshot ||
    typeof snapshot.id !== "string" ||
    !Number.isFinite(snapshot.at) ||
    ![0, 1].includes(snapshot.initial) ||
    !Number.isInteger(snapshot.repairs) ||
    snapshot.repairs < 0 ||
    snapshot.repairs > 2
  )
    throw Error("缓存的请求预算无效");
  const tasks = read(),
    existing = tasks.find((t) => t.id === snapshot.id);
  const next = {
    ...snapshot,
    initial: Math.max(snapshot.initial, existing?.initial || 0),
    repairs: Math.max(snapshot.repairs, existing?.repairs || 0),
    cacheHits: (existing?.cacheHits || 0) + 1,
  };
  if (!existing && tasks.length >= 200)
    throw Error("设计任务记录已达200条，不能自动删除旧预算");
  write([...tasks.filter((t) => t.id !== snapshot.id), next]);
  return next;
}
