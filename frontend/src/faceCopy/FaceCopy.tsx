import { useEffect, useMemo, useRef, useState } from "react";
import { ScanLine, X, Upload, ArrowRight } from "lucide-react";
import type { Profile, Project } from "../domain";
import { devices } from "../devices";
import { requestFaceCopy } from "../api";
import { readDesignReference } from "../aiDesign";
import Models from "../Models";
import Scene from "../Scene";
import { captureWatchface } from "../watchfaceCapture";
import {
  decode,
  locate,
  palette,
  rectify,
  square,
  type Photo,
  type Quad,
} from "./photo";
import {
  bindings,
  bindingNames,
  buildCopy,
  copyContext,
  correctCopy,
  modes,
  parseCopy,
  fitReadouts,
  types,
  type Analysis,
  type Item,
  type Mode,
} from "./rebuild";
import { calibrate } from "./vision";
import { applyTicks, detectTicks } from "./ticks";
import { libraryFonts } from "../fontLibrary";
import "./copy.css";

function Crop({ photo, change }: { photo: Photo; change: (p: Photo) => void }) {
  const { image, quad: q, angle } = photo,
    w = image.width,
    h = image.height;
  const drag = useRef<{ x: number; y: number; index: number; q: Quad } | null>(
    null,
  );
  const radius = Math.max(w, h) / 50;
  const set = (quad: Quad) => change({ ...photo, quad });
  const scale = (amount: number) => {
    const x = q.reduce((s, p) => s + p.x / 4, 0),
      y = q.reduce((s, p) => s + p.y / 4, 0);
    set(
      q.map((p) => ({
        x: Math.min(w, Math.max(0, x + (p.x - x) * amount)),
        y: Math.min(h, Math.max(0, y + (p.y - y) * amount)),
      })) as Quad,
    );
  };
  return (
    <div>
      <svg
        className="fc-crop"
        viewBox={[-radius, -radius, w + radius * 2, h + radius * 2].join(" ")}
        onPointerDown={(e) => {
          const svg = e.currentTarget;
          const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
            svg.getScreenCTM()!.inverse(),
          );
          const index = q.findIndex(
            (v) => Math.hypot(p.x - v.x, p.y - v.y) < radius * 1.8,
          );
          drag.current = { x: p.x, y: p.y, index, q };
          svg.setPointerCapture(e.pointerId);
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
            e.currentTarget.getScreenCTM()!.inverse(),
          );
          const moving = d.index < 0 ? d.q : [d.q[d.index]];
          const dx = Math.max(
            -Math.min(...moving.map((v) => v.x)),
            Math.min(w - Math.max(...moving.map((v) => v.x)), p.x - d.x),
          );
          const dy = Math.max(
            -Math.min(...moving.map((v) => v.y)),
            Math.min(h - Math.max(...moving.map((v) => v.y)), p.y - d.y),
          );
          set(
            d.q.map((v, i) =>
              d.index < 0 || d.index === i ? { x: v.x + dx, y: v.y + dy } : v,
            ) as Quad,
          );
        }}
      >
        <image width={w} height={h} href={image.src} />
        <polygon
          points={q.map((v) => v.x + "," + v.y).join(" ")}
          fill="#45d6be10"
          stroke="#45d6be"
          strokeWidth={radius * 0.25}
        />
        {q.map((v, i) => (
          <circle
            key={i}
            cx={v.x}
            cy={v.y}
            r={radius}
            fill="#45d6be"
            stroke="#102430"
            strokeWidth={radius * 0.15}
          />
        ))}
      </svg>
      <div className="fc-row">
        <button onClick={() => set(locate(image))}>自动定位</button>
        <button
          onClick={() =>
            change({
              image,
              angle: 0,
              quad: square(w / 2, h / 2, Math.min(w, h) / 2),
            })
          }
        >
          居中
        </button>
        <button onClick={() => scale(0.9)}>缩小选框</button>
        <button onClick={() => scale(1.1)}>放大选框</button>
      </div>
      <label>
        旋转 {angle}°
        <input
          type="range"
          min="-180"
          max="180"
          value={angle}
          onChange={(e) => change({ ...photo, angle: +e.target.value })}
        />
      </label>
    </div>
  );
}

type Props = {
  profiles: Profile[];
  onProfiles: (v: Profile[]) => void;
  onCreate: (v: Project, trace?: string) => Promise<void>;
  onClose: () => void;
};
export default function FaceCopy({
  profiles,
  onProfiles,
  onCreate,
  onClose,
}: Props) {
  const [photos, updatePhotos] = useState<Photo[]>([]),
    [active, setActive] = useState(0);
  const [device, setDevice] = useState(
    devices.find((d) => d.id === "venu445mm")!,
  );
  const [name, setName] = useState("FaceCopy"),
    [mode, setMode] = useState<Mode>("mixed"),
    [prompt, setPrompt] = useState("");
  const [profileId, setProfileId] = useState(
      profiles.find((p) => p.supportsImages)?.id || "",
    ),
    [settings, setSettings] = useState(false);
  const model =
    profiles.find((p) => p.id === profileId) ||
    profiles.find((p) => p.supportsImages) ||
    profiles[0];
  const [consent, setConsent] = useState("");
  const profileKey = JSON.stringify([model?.id, model?.model, model?.url]);
  const vision = !!model?.supportsImages || consent === profileKey;
  const [error, setError] = useState(""),
    [info, setInfo] = useState(""),
    [busy, setBusy] = useState("");
  const [draft, setDraft] = useState<Analysis>(),
    [undo, setUndo] = useState<Analysis>();
  const [compare, setCompare] = useState("并排"),
    [amount, setAmount] = useState(50);
  const ctrl = useRef<AbortController | null>(null);
  const [options, setOptions] = useState({
    positions: true,
    colors: true,
    fonts: true,
  });
  const [matches, setMatches] = useState<Record<number, string[]>>({});
  const [keepTrace, setKeepTrace] = useState(false);
  const [review, setReview] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [pendingPhotos, setPendingPhotos] = useState(photos);
  useEffect(() => {
    const id = setTimeout(() => setPendingPhotos(photos), 90);
    return () => clearTimeout(id);
  }, [photos]);
  useEffect(() => () => ctrl.current?.abort(), []);
  const crops = useMemo(() => {
    try {
      return {
        list: pendingPhotos.map((p) => {
          const canvas = rectify(p);
          return { canvas, url: canvas.toDataURL(), colors: palette(canvas) };
        }),
        error: "",
      };
    } catch (e) {
      return { list: [], error: (e as Error).message };
    }
  }, [pendingPhotos]);
  const first = crops.list[0],
    shown = crops.list[active];
  const built = useMemo(() => {
    if (!draft || !first) return;
    try {
      return { ok: buildCopy(draft, device, name, first.canvas) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [draft, first, device, name]);
  const data = built?.ok;
  const ticks = useMemo(
    () => (review && first ? detectTicks(first.canvas) : undefined),
    [review, first],
  );
  async function refine() {
    if (!draft || !first) return;
    setBusy("正在匹配字形和像素");
    setError("");
    try {
      const { next, colors, positions, fonts, matches } = await calibrate(
        draft,
        first.canvas,
        options,
      );
      buildCopy(next, device, name, first.canvas);
      if (JSON.stringify(next) !== JSON.stringify(draft)) {
        setUndo(draft);
        setDraft(next);
      }
      setMatches(matches);
      setInfo(
        "文字定位 " +
          positions +
          " 处 · 取色 " +
          colors +
          " 处 · 时间字体 " +
          fonts +
          " 处，低匹配项保留原样",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  function addTicks() {
    if (!draft || !ticks) return;
    try {
      const next = structuredClone(draft);
      const action = applyTicks(next.items, ticks);
      buildCopy(next, device, name, first.canvas);
      if (JSON.stringify(draft) !== JSON.stringify(next)) {
        setUndo(draft);
        setDraft(next);
        setMatches({});
      }
      setInfo(
        "已" + action + " " + ticks.count + " 格刻度，请核对是否与原有圆环重复",
      );
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function setPhotos(next: Photo[]) {
    updatePhotos(next);
    setDraft(undefined);
    setUndo(undefined);
    setInfo("");
  }
  async function upload(files: File[]) {
    if (!files.length) return;
    if (files.length + photos.length > 3) {
      setError("最多一张主图和两张辅助图");
      return;
    }
    setBusy("处理图片");
    setError("");
    try {
      const added = await Promise.all(
        files.map(async (f) => {
          const ref = await readDesignReference(f);
          const image = await decode(ref.data);
          if (Math.min(image.width, image.height) < 64)
            throw Error("图片太小，请使用更清晰的图片");
          return { image, quad: locate(image), angle: 0 };
        }),
      );
      setActive(photos.length);
      setPhotos([...photos, ...added]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function run(correction = false) {
    if (ctrl.current || !first || !model || photos !== pendingPhotos) return;
    const op = new AbortController();
    ctrl.current = op;
    setBusy(correction ? "校正布局" : "识别控件");
    setError("");
    setInfo("");
    try {
      const images = crops.list.map((v) => v.url);
      if (correction && data)
        images.push(
          (await captureWatchface(data.result, data.preview, false)).data,
        );
      op.signal.throwIfAborted();
      const raw = await requestFaceCopy(
        { ...model, supportsImages: vision },
        copyContext(
          device,
          mode,
          first.colors,
          prompt,
          correction ? draft : undefined,
        ),
        images,
        op.signal,
      );
      op.signal.throwIfAborted();
      const next =
        correction && draft
          ? correctCopy(raw, draft)
          : parseCopy(raw, mode, first.canvas);
      buildCopy(next, device, name, first.canvas);
      if (correction && draft) {
        if (JSON.stringify(next) === JSON.stringify(draft)) {
          setInfo("模型没有建议新的调整");
          return;
        }
        setUndo(draft);
      }
      setMatches({});
      if (!correction) setUndo(undefined);
      setDraft(next);
      setReview(true);
    } catch (e) {
      setError(op.signal.aborted ? "已停止等待模型响应" : (e as Error).message);
    } finally {
      ctrl.current = null;
      setBusy("");
    }
  }
  function edit(index: number, patch: Partial<Item>) {
    if (!draft) return;
    setDraft({
      ...draft,
      items: draft.items.map((v, i) => (i === index ? { ...v, ...patch } : v)),
    });
    setError("");
    setInfo("");
  }
  async function adopt() {
    if (!data || data.errors.length) return;
    setBusy("保存项目");
    setError("");
    try {
      await onCreate(data.result, keepTrace ? first.url : undefined);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  if (settings)
    return (
      <div className="ai-design-overlay">
        <section className="ai-design-dialog ai-design-models">
          <Models
            profiles={profiles}
            onSave={onProfiles}
            onBack={() => setSettings(false)}
          />
        </section>
      </div>
    );
  const ready =
    !!model?.model.trim() && vision && !!first && pendingPhotos === photos;
  const modelPicker = (
    <>
      <div className="fc-row">
        <label className="fc-grow">
          视觉模型
          <select
            value={model?.id || ""}
            onChange={(e) => setProfileId(e.target.value)}
          >
            {!profiles.length && <option value="">未配置</option>}
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} / {p.model}
                {p.supportsImages ? "" : " · 未确认视觉"}
              </option>
            ))}
          </select>
        </label>
        <button onClick={() => setSettings(true)}>模型设置</button>
      </div>
      {!model?.supportsImages &&
        (model ? (
          <label className="fc-opt">
            <input
              type="checkbox"
              checked={vision}
              onChange={(e) => setConsent(e.target.checked ? profileKey : "")}
            />
            仅本次确认该模型支持图片理解，允许发送选区
          </label>
        ) : (
          <p className="fc-alert">请先配置支持图片理解的模型。</p>
        ))}
    </>
  );
  return (
    <div className="ai-design-overlay fc-overlay">
      <section
        className="ai-design-dialog fc"
        role="dialog"
        aria-modal="true"
        aria-label="FaceCopy"
      >
        <header className="ai-design-heading">
          <div>
            <h2>
              <ScanLine color="#49dac2" />
              FaceCopy
            </h2>
            <p>
              {review
                ? "02　核对控件 · 对比原图"
                : "01　选取盘面 · 设置目标设备"}
            </p>
          </div>
          <button
            aria-label="关闭 FaceCopy"
            disabled={busy === "保存项目"}
            onClick={() => {
              ctrl.current?.abort();
              onClose();
            }}
          >
            <X size={18} />
          </button>
        </header>
        <fieldset disabled={!!busy}>
          {!review ? (
            <div className="fc-grid">
              <div className="fc-pane">
                <div className="fc-row">
                  <h3 className="fc-grow">参考图片</h3>
                  <input
                    hidden
                    ref={file}
                    aria-label="选择表盘图片"
                    type="file"
                    accept="image/png,image/webp,image/jpeg"
                    multiple
                    onChange={(e) => {
                      void upload(Array.from(e.target.files || []));
                      e.target.value = "";
                    }}
                  />
                  {photos.length > 0 && photos.length < 3 && (
                    <button onClick={() => file.current?.click()}>
                      添加辅助图
                    </button>
                  )}
                </div>
                {!photos.length ? (
                  <button
                    className="fc-drop"
                    onClick={() => file.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (!busy) void upload(Array.from(e.dataTransfer.files));
                    }}
                  >
                    <Upload size={32} />
                    选择或拖入表盘照片
                    <small>PNG / JPEG / WebP · 单张不超过 4 MB</small>
                  </button>
                ) : (
                  <>
                    <div className="fc-row">
                      {photos.map((p, i) => (
                        <button
                          key={i}
                          aria-pressed={active === i}
                          onClick={() => setActive(i)}
                        >
                          {i ? "辅助图 " + i : "主图"}
                        </button>
                      ))}
                      <button
                        onClick={() => {
                          setPhotos(photos.filter((_, i) => i !== active));
                          setActive(0);
                          setError("");
                        }}
                      >
                        移除当前图片
                      </button>
                    </div>
                    <Crop
                      photo={photos[active]}
                      change={(p) =>
                        setPhotos(photos.map((v, i) => (i === active ? p : v)))
                      }
                    />
                    <p>
                      拖动选框定位，四角分别对准屏幕外接框。辅助图可帮助辨认不同状态，按主图生成一套布局。
                    </p>
                  </>
                )}
              </div>
              <div className="fc-pane">
                <div className="fc-row">
                  {shown && (
                    <img className="fc-small" src={shown.url} alt="选区预览" />
                  )}
                  <label className="fc-grow">
                    项目名称
                    <input
                      maxLength={60}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                </div>
                {shown && (
                  <div className="fc-row">
                    {shown.colors.map((c, i) => (
                      <i
                        className="fc-chip"
                        key={i}
                        title={c}
                        style={{ background: c }}
                      />
                    ))}
                  </div>
                )}
                <div className="fc-devices">
                  {(["series", "model", "size"] as const).map((key, i) => {
                    const list = devices.filter(
                      (d) =>
                        i === 0 ||
                        (d.series === device.series &&
                          (i === 1 || d.model === device.model)),
                    );
                    return (
                      <label key={key}>
                        {["系列", "型号", "尺寸"][i]}
                        <select
                          value={device[key]}
                          onChange={(e) =>
                            setDevice(
                              list.find((d) => d[key] === e.target.value)!,
                            )
                          }
                        >
                          {[...new Set(list.map((d) => d[key]))].map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </div>
                <p>
                  {device.id} · {device.pixels} × {device.pixels} px
                </p>
                <label>
                  还原模式
                  <select
                    value={mode}
                    onChange={(e) => {
                      setMode(e.target.value as Mode);
                      setDraft(undefined);
                      setUndo(undefined);
                    }}
                  >
                    {Object.entries(modes).map(([id, title]) => (
                      <option key={id} value={id}>
                        {title}
                      </option>
                    ))}
                  </select>
                </label>
                <p>
                  {
                    {
                      exact: "优先保留原始比例和配色，用基础图形近似装饰。",
                      controls: "只使用可编辑控件及库内图标，简化复杂装饰。",
                      mixed:
                        "允许截取小块静态装饰，采用的切片在后续编译时会随工程提交。",
                      style: "提取配色与信息，允许模型重新排版。",
                    }[mode]
                  }
                </p>
                {modelPicker}
                <label>
                  补充要求
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="例如，保留原图配色，把天气换成血氧"
                  />
                </label>
                <p>
                  点击识别后，仅将裁剪后的盘面与设计要求发送给所选模型。每次点击调用一次，可能产生费用。
                </p>
              </div>
            </div>
          ) : null}
          {review && draft && first && (
            <div className="fc-grid fc-review">
              <div className="fc-pane">
                <div className="fc-row">
                  {["并排", "叠加", "滑动", "差异"].map((v) => (
                    <button
                      key={v}
                      aria-pressed={compare === v}
                      onClick={() => setCompare(v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                {data && (
                  <div
                    className={
                      "fc-comp" + (compare === "并排" ? " fc-side" : "")
                    }
                  >
                    <img src={first.url} alt="原始盘面" />
                    <div
                      className="fc-live"
                      style={
                        compare === "差异"
                          ? { mixBlendMode: "difference" }
                          : compare === "叠加"
                            ? { opacity: amount / 100 }
                            : compare === "滑动"
                              ? {
                                  clipPath:
                                    "inset(0 " + (100 - amount) + "% 0 0)",
                                }
                              : {}
                      }
                    >
                      <Scene
                        exact
                        project={data.result}
                        preview={data.preview}
                      />
                    </div>
                  </div>
                )}
                {compare === "并排" ? (
                  <p className="fc-center">左侧为原图　·　右侧为重建预览</p>
                ) : compare === "差异" ? (
                  <p>
                    黑色表示相同，亮色表示差异。字体和模拟数值也会影响结果。
                  </p>
                ) : (
                  <input
                    aria-label="对比比例"
                    type="range"
                    value={amount}
                    onChange={(e) => setAmount(+e.target.value)}
                  />
                )}
                <div className="fc-row">
                  <label>
                    对比时间
                    <input
                      type="time"
                      value={draft.time}
                      onChange={(e) => {
                        if (e.target.value)
                          setDraft({ ...draft, time: e.target.value });
                      }}
                    />
                  </label>
                  <label>
                    背景色
                    <input
                      type="color"
                      value={draft.background}
                      onChange={(e) =>
                        setDraft({ ...draft, background: e.target.value })
                      }
                    />
                  </label>
                  <span>
                    {device.model} · {device.size}
                  </span>
                </div>
                <p>
                  识别读数仅用于对比。未识别的值采用模拟数据，息屏保留时分。
                </p>
                <label className="fc-opt">
                  <input
                    type="checkbox"
                    checked={keepTrace}
                    onChange={(e) => setKeepTrace(e.target.checked)}
                  />
                  保留选区为编辑器参考底图（仅本机，不导出）
                </label>
                <section className="fc-calibrate" aria-label="本地精调">
                  <b>本地精调</b>
                  <div className="fc-row">
                    {(["positions", "colors", "fonts"] as const).map((k, i) => (
                      <label key={k}>
                        <input
                          type="checkbox"
                          checked={options[k]}
                          onChange={(e) =>
                            setOptions({ ...options, [k]: e.target.checked })
                          }
                        />
                        {["文字定位", "原图取色", "时间字体"][i]}
                      </label>
                    ))}
                    <button
                      className="fc-action"
                      onClick={refine}
                      disabled={!Object.values(options).some(Boolean)}
                    >
                      按原图校准
                    </button>
                  </div>
                  <p>
                    先核对对比时间。校准不调用模型。展开控件的「微调」可手选字体。
                  </p>
                  {Object.entries(matches).map(([i, fonts]) => (
                    <p key={i}>
                      {draft.items[+i]?.name} · 字形相似度 {fonts.join(" / ")}
                    </p>
                  ))}
                  {ticks ? (
                    <div className="fc-row">
                      <span>
                        外圈 {ticks.count} 格 · 半径{" "}
                        {Math.round((ticks.r * device.pixels) / 1000)} px
                      </span>
                      <button onClick={addTicks}>应用识别刻度</button>
                    </div>
                  ) : (
                    <p>未检测到稳定的整圈刻度，可展开圆环控件手动设置。</p>
                  )}
                </section>
                {draft.notes && (
                  <details>
                    <summary>识别说明与省略项</summary>
                    <p>{draft.notes}</p>
                  </details>
                )}
                {modelPicker}
                <label>
                  校正要求
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                  />
                </label>
                <p>
                  校正会把原图选区和当前预览一起发送给模型，仅调整已有控件的样式和位置。
                </p>
                <div className="fc-row">
                  <button
                    disabled={!ready || !data || !!data.errors.length}
                    onClick={() => run(true)}
                  >
                    AI 校正一次
                  </button>
                  <button
                    title="在浏览器中微调文字位置和大小，减少拥挤与出界，不调用模型"
                    onClick={() => {
                      const { next, moved, unresolved } = fitReadouts(draft);
                      if (moved) {
                        setUndo(draft);
                        setDraft(next);
                      }
                      setError("");
                      setInfo(
                        (moved
                          ? "已调整 " + moved + " 个文字控件"
                          : "未调整文字控件") +
                          (unresolved
                            ? "，还有 " + unresolved + " 个需手动检查"
                            : "，请核对布局"),
                      );
                    }}
                  >
                    本地避让
                  </button>
                  {undo && (
                    <button
                      onClick={() => {
                        setMatches({});
                        setDraft(undo);
                        setUndo(undefined);
                        setInfo("");
                        setError("");
                      }}
                    >
                      恢复校正前
                    </button>
                  )}
                </div>
              </div>
              <div className="fc-pane">
                <h3>
                  核对控件 · {draft.items.filter((v) => !v.skip).length} /{" "}
                  {draft.items.length}
                </h3>
                <p>
                  展开可微调位置、大小与颜色。请核对标黄的推测项，取消勾选可跳过。
                </p>
                {draft.items.some(
                  (v) =>
                    !v.skip &&
                    bindings(v.kind).length &&
                    !bindings(v.kind).includes(v.source),
                ) && (
                  <button
                    className="fc-ignore"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        items: draft.items.map((v) =>
                          bindings(v.kind).length &&
                          !bindings(v.kind).includes(v.source)
                            ? { ...v, skip: true }
                            : v,
                        ),
                      })
                    }
                  >
                    跳过所有待绑定项
                  </button>
                )}
                <div className="fc-list">
                  {draft.items.map((v, i) => {
                    const list = bindings(v.kind),
                      unknown = list.length > 0 && !list.includes(v.source);
                    return (
                      <article key={i} className={v.skip ? "fc-skip" : ""}>
                        <div className="fc-row">
                          <input
                            type="checkbox"
                            aria-label={"保留 " + v.name}
                            checked={!v.skip}
                            onChange={(e) =>
                              edit(i, { skip: !e.target.checked })
                            }
                          />
                          <div className="fc-grow">
                            {v.name}
                            <small
                              className={
                                unknown || v.confidence < 0.8 ? "fc-alert" : ""
                              }
                            >
                              {types[v.kind]} ·{" "}
                              {unknown
                                ? "待绑定"
                                : Math.round(v.confidence * 100) + "%"}
                              {v.sample !== undefined ? " · " + v.sample : ""}
                            </small>
                          </div>
                          {list.length > 0 && (
                            <select
                              disabled={v.skip}
                              aria-label={"绑定 " + v.name}
                              value={unknown ? "" : v.source}
                              onChange={(e) =>
                                edit(i, {
                                  source: e.target.value,
                                  unit: "",
                                  sample: undefined,
                                  goal: 0,
                                })
                              }
                            >
                              {unknown && <option value="">请选择</option>}
                              {list.map((b) => (
                                <option key={b} value={b}>
                                  {bindingNames[b] || b}
                                </option>
                              ))}
                            </select>
                          )}
                          <input
                            aria-label={"配色 " + v.name}
                            type="color"
                            disabled={v.kind === "art"}
                            value={v.color}
                            onChange={(e) => edit(i, { color: e.target.value })}
                          />
                        </div>
                        <details>
                          <summary>微调</summary>
                          <div className="fc-fields">
                            {v.box.map((n, j) => (
                              <label key={j}>
                                {["左", "上", "宽", "高"][j]}
                                <input
                                  type="number"
                                  min={j < 2 ? 0 : 1}
                                  max={1000}
                                  value={n}
                                  onChange={(e) => {
                                    const b = v.box.slice();
                                    b[j] = Math.min(
                                      1000,
                                      Math.max(j < 2 ? 0 : 1, +e.target.value),
                                    );
                                    if (j < 2)
                                      b[j] = Math.min(b[j], 1000 - b[j + 2]);
                                    else b[j] = Math.min(b[j], 1000 - b[j - 2]);
                                    edit(i, { box: b });
                                  }}
                                />
                              </label>
                            ))}
                            {["time", "metric", "date", "text"].includes(
                              v.kind,
                            ) && (
                              <label>
                                字号
                                <input
                                  type="number"
                                  min="0"
                                  max="440"
                                  value={v.size}
                                  onChange={(e) =>
                                    edit(i, {
                                      size: Math.max(
                                        0,
                                        Math.min(440, +e.target.value),
                                      ),
                                    })
                                  }
                                />
                              </label>
                            )}
                            {["time", "metric", "text", "date"].includes(
                              v.kind,
                            ) && (
                              <label style={{ gridColumn: "span 2" }}>
                                字体
                                <select
                                  aria-label={"字体 " + v.name}
                                  value={v.font || ""}
                                  onChange={(e) =>
                                    edit(i, { font: e.target.value })
                                  }
                                >
                                  <option value="">系统默认</option>
                                  {libraryFonts.map((f) => (
                                    <option value={f.id} key={f.id}>
                                      {f.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                            {v.kind === "ring" && (
                              <label>
                                刻度数
                                <input
                                  aria-label={"刻度数 " + v.name}
                                  type="number"
                                  min="0"
                                  max="180"
                                  value={v.count}
                                  onBlur={() => {
                                    if (v.count > 0 && v.count < 4)
                                      edit(i, { count: 4 });
                                  }}
                                  onChange={(e) =>
                                    edit(i, {
                                      count: Math.max(
                                        0,
                                        Math.min(
                                          180,
                                          Math.round(+e.target.value),
                                        ),
                                      ),
                                    })
                                  }
                                />
                                <small>0 为连续，4–180 为刻度</small>
                              </label>
                            )}
                            {v.kind === "metric" && (
                              <>
                                <label>
                                  对比值
                                  <input
                                    type="number"
                                    value={v.sample ?? ""}
                                    onChange={(e) =>
                                      edit(i, {
                                        sample:
                                          e.target.value === ""
                                            ? undefined
                                            : +e.target.value,
                                      })
                                    }
                                  />
                                </label>
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={!!v.unit}
                                    onChange={(e) =>
                                      edit(i, {
                                        unit: e.target.checked ? "auto" : "",
                                      })
                                    }
                                  />
                                  显示单位
                                </label>
                              </>
                            )}
                            {v.kind === "text" && (
                              <label>
                                文字
                                <input
                                  value={v.text}
                                  maxLength={80}
                                  onChange={(e) =>
                                    edit(i, { text: e.target.value })
                                  }
                                />
                              </label>
                            )}
                            {v.kind === "ring" &&
                              (["start", "end", "stroke"] as const).map(
                                (key, j) => (
                                  <label key={key}>
                                    {["起始角", "结束角", "线宽"][j]}
                                    <input
                                      type="number"
                                      min={j === 2 ? 1 : -360}
                                      max={j === 2 ? 70 : 360}
                                      value={v[key]}
                                      onChange={(e) =>
                                        edit(i, {
                                          [key]: Math.min(
                                            j === 2 ? 70 : 360,
                                            Math.max(
                                              j === 2 ? 1 : -360,
                                              +e.target.value,
                                            ),
                                          ),
                                        })
                                      }
                                    />
                                  </label>
                                ),
                              )}
                            {["ring", "meter"].includes(v.kind) && (
                              <label>
                                目标
                                <input
                                  type="number"
                                  min={0}
                                  max={1000000}
                                  value={v.goal}
                                  onChange={(e) =>
                                    edit(i, {
                                      goal: Math.min(
                                        1000000,
                                        Math.max(0, +e.target.value),
                                      ),
                                    })
                                  }
                                />
                              </label>
                            )}
                          </div>
                          <small>
                            坐标按 1000 × 1000 换算，字号和目标填 0 使用默认值。
                          </small>
                        </details>
                      </article>
                    );
                  })}
                </div>
                {data?.errors.map((msg, i) => (
                  <p key={i} className="fc-alert">
                    {msg}
                  </p>
                ))}
                {!!data?.warnings.length && (
                  <details open>
                    <summary className="fc-alert">布局与单位提醒</summary>
                    {data.warnings.map((msg, i) => (
                      <p key={i}>{msg}</p>
                    ))}
                  </details>
                )}
              </div>
            </div>
          )}
        </fieldset>
        <footer className="fc-row">
          <div className="fc-grow" role="status">
            {busy ? (
              busy + "…"
            ) : error || crops.error || built?.error ? (
              <span className="fc-alert">
                {error || crops.error || built?.error}
              </span>
            ) : (
              info ||
              (review ? "采用后可在编辑器继续调整" : "仅创建设计，不自动编译")
            )}
          </div>
          {ctrl.current && (
            <button onClick={() => ctrl.current?.abort()}>取消请求</button>
          )}
          {review ? (
            <>
              <button
                disabled={!!busy}
                onClick={() => {
                  setReview(false);
                  setError("");
                  setInfo("");
                }}
              >
                重新选图
              </button>
              <button
                className="primary"
                disabled={!!busy || !data || !!data.errors.length}
                onClick={adopt}
              >
                采用设计并编辑 <ArrowRight size={16} />
              </button>
            </>
          ) : (
            <>
              {draft && (
                <button disabled={!!busy} onClick={() => setReview(true)}>
                  返回核对
                </button>
              )}
              <button
                className="primary"
                disabled={!!busy || !ready || !name.trim()}
                onClick={() => run()}
              >
                识别并重建 <ArrowRight size={16} />
              </button>
            </>
          )}
        </footer>
      </section>
    </div>
  );
}
