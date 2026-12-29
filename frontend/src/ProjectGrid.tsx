import {
  Children,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Download } from "lucide-react";
import { loadReferencePackage } from "./builtins";
import type { Project } from "./domain";
import { referenceAttributions } from "./attribution";
import ReferenceDetails from "./ReferenceDetails";
import devices from "./covers/devices.json";
import "./gallery.css";

const covers = import.meta.glob<string>("./covers/*.webp", {
  eager: true,
  import: "default",
  query: "?url&no-inline",
});
export const catalog = [...referenceAttributions].sort(
  (a, b) => Number(b.authorship === "self") - Number(a.authorship === "self"),
);

export function ReferenceCard({
  item,
  ready,
  onOpen,
  onExport,
}: {
  item: (typeof catalog)[number];
  ready: boolean;
  onOpen: (p: Project) => void;
  onExport: (p: Project) => void;
}) {
  const [busy, setBusy] = useState(false),
    [failed, setFailed] = useState<"open" | "export">();
  const [missing, setMissing] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function load(action: "open" | "export") {
    if (busy || !ready) return;
    setBusy(true);
    setFailed(undefined);
    try {
      const project = await loadReferencePackage(item);
      if (mounted.current) (action === "open" ? onOpen : onExport)(project);
    } catch {
      if (mounted.current) setFailed(action);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  const url = covers["./covers/" + item.template + ".webp"];
  return (
    <article className="project-card reference-card" aria-busy={busy}>
      <button
        className="project-thumbnail"
        aria-label={"使用 " + item.name}
        disabled={busy || !ready}
        onClick={() => load("open")}
      >
        {url && !missing ? (
          <img
            alt=""
            width="210"
            height="210"
            src={url}
            decoding="async"
            onError={() => setMissing(true)}
          />
        ) : (
          <span>{item.name} · 暂无预览</span>
        )}
        {busy && <span role="status">正在加载工程…</span>}
      </button>
      {failed && (
        <button
          className="gallery-retry"
          disabled={busy}
          onClick={() => load(failed)}
        >
          工程加载失败，点击重试
        </button>
      )}
      <ReferenceDetails id={item.id} />
      <div className="project-card-info">
        <div>
          <b>{item.name}</b>
          <span className="project-badges">
            <span className="reference-badge">默认参考 · 不可删除</span>
            {item.authorship === "self" && (
              <span className="authorship-badge">自主</span>
            )}
          </span>
          <p>
            {devices[item.template as keyof typeof devices] || "参考表盘"} ·
            完整工程 · 点击创建副本
          </p>
        </div>
        <button
          aria-label={"导出 " + item.name}
          disabled={busy}
          onClick={() => load("export")}
        >
          <Download size={15} />
        </button>
      </div>
    </article>
  );
}

export function ProjectGrid({ children }: { children: ReactNode }) {
  const grid = useRef<HTMLDivElement>(null),
    more = useRef<HTMLButtonElement>(null);
  const [cols, setCols] = useState(5),
    [rows, setRows] = useState(2);
  const cards = Children.toArray(children);
  const end = cols * rows;
  useLayoutEffect(() => {
    const el = grid.current!;
    const measure = () =>
      setCols(
        Math.max(1, getComputedStyle(el).gridTemplateColumns.split(" ").length),
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const el = more.current;
    if (!el || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer.disconnect();
        setRows(rows + 2);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [rows, cols, cards.length]);
  return (
    <>
      <div className="project-grid" ref={grid}>
        {cards.slice(0, end)}
      </div>
      {end < cards.length && (
        <button
          className="gallery-more"
          ref={more}
          onClick={() => setRows(rows + 2)}
        >
          加载更多表盘
        </button>
      )}
    </>
  );
}
