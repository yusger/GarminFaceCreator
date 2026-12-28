import { useEffect, useState } from "react";

// Deliberately outside Project: not included in snapshots, AI prompts or build inputs.
export function referenceImage(
  id: string,
  write?: string | null,
): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("gfc-local-tracing", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("dials");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction(
          "dials",
          write === undefined ? "readonly" : "readwrite",
        );
        const store = tx.objectStore("dials");
        const result =
          write === undefined
            ? store.get(id)
            : write === null
              ? store.delete(id)
              : store.put(write, id);
        tx.oncomplete = () =>
          resolve(write === undefined ? result.result : (write ?? undefined));
        tx.onabort = () => reject(tx.error);
      } catch (e) {
        reject(e);
      } finally {
        db.close();
      }
    };
  });
}
export function useReference(
  id: string | undefined,
  notice: (s: string) => void,
) {
  const [stored, setStored] = useState<{ id: string; url: string }>();
  const [show, setShow] = useState(false),
    [difference, setDifference] = useState(false),
    [opacity, setOpacity] = useState(45);
  const url = stored?.id === id ? stored?.url : undefined;
  useEffect(() => {
    let active = true;
    setStored(undefined);
    setShow(false);
    setOpacity(45);
    setDifference(false);
    if (id)
      referenceImage(id)
        .then((url) => {
          if (active && url?.startsWith("data:image/png;base64,"))
            setStored({ id, url });
        })
        .catch(() => {
          if (active) notice("无法读取本地参考底图");
        });
    return () => {
      active = false;
    };
  }, [id]);
  useEffect(() => {
    if (!url) return;
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.code !== "KeyR" ||
        document.querySelector('[role="dialog"],dialog[open]') ||
        (e.target instanceof Element &&
          e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      e.preventDefault();
      setShow((v) => !v);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [url]);
  if (!url || !id) return {};
  return {
    controls: (
      <div className="fc-reference">
        <button
          aria-pressed={show}
          onClick={() => setShow(!show)}
          title="切换本机参考底图 (R)"
        >
          参考底图 <kbd>R</kbd>
        </button>
        {show && (
          <>
            <input
              aria-label="底图不透明度"
              type="range"
              min={1}
              max={100}
              value={opacity}
              onChange={(e) => setOpacity(+e.target.value)}
            />
            <span>{opacity}%</span>
            <button
              aria-pressed={difference}
              onClick={() => setDifference(!difference)}
            >
              差异
            </button>
            <span>锁定 · 仅本机</span>
            <button
              onClick={async () => {
                if (!confirm("移除此项目的本机参考底图？不会更改表盘控件。"))
                  return;
                try {
                  await referenceImage(id, null);
                  setStored((v) => (v?.id === id ? undefined : v));
                } catch {
                  notice("移除参考底图失败");
                }
              }}
            >
              移除底图
            </button>
          </>
        )}
      </div>
    ),
    image: show && (
      <img
        className="fc-trace"
        src={url}
        draggable={false}
        alt="本机参考底图"
        style={{
          opacity: opacity / 100,
          mixBlendMode: difference ? "difference" : "normal",
        }}
      />
    ),
  };
}
