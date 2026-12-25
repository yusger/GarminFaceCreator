import { useId } from "react";
import type { Layer, Project } from "./domain";

const referenceId = "00000000-0000-4000-8000-000000000001";
// This adapter mirrors the preserved ClownWatch native renderer. It does not
// advertise gradient support for arbitrary shapes or regenerated engineering.
export function nativeClownTongue(project: Project, layer: Layer): boolean {
  return (
    (project.referenceId || project.id) === referenceId &&
    project.files?.some((f) => f.path === "source/ClownWatchView.mc") &&
    project.layers.some(
      (item) =>
        item.id === "clown-layer-54" && item.kind === "polygon" && item.h > 0,
    ) &&
    ((layer.id === "clown-layer-54" && layer.kind === "polygon") ||
      (layer.id === "clown-layer-55" && layer.kind === "rect"))
  );
}
export function shadeClownColor(color: string, factor: number): string {
  return (
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.floor(parseInt(color.slice(i, i + 2), 16) * factor)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export default function NativeClownTongue({
  project,
  layer: l,
}: {
  project: Project;
  layer: Layer;
}) {
  const id = "clown-tongue-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const body = project.layers.find((item) => item.id === "clown-layer-54")!;
  const y = body.y - l.y;
  const color = body.color;
  const fill = l.fillEnabled === false ? "none" : `url(#${id})`;
  const stroke = l.strokeEnabled ? l.strokeColor || l.color : "none";
  return (
    <g opacity={l.opacity ?? 1}>
      <defs>
        <linearGradient
          id={id}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1={y}
          x2="0"
          y2={y + body.h}
          colorInterpolation="sRGB"
        >
          <stop offset="0" stopColor={shadeClownColor(color, 0.12)} />
          <stop offset="1" stopColor={color} />
        </linearGradient>
      </defs>
      {l.kind === "polygon" ? (
        <>
          <polygon
            points={l
              .polygonPoints!.map(([x, y]) => `${x * l.w},${y * l.h}`)
              .join(" ")}
            fill={fill}
            stroke={stroke}
            strokeWidth={l.strokeWidth || 2}
          />
          {/* Native drawFace outlines the two sides and the lower arc, without a top edge. */}
          {l.fillEnabled !== false && (
            <polyline
              points={l
                .polygonPoints!.slice(1)
                .concat([l.polygonPoints![0]])
                .map(([x, y]) => `${x * l.w},${y * l.h}`)
                .join(" ")}
              fill="none"
              stroke={color}
              strokeWidth={1}
            />
          )}
        </>
      ) : (
        <rect
          width={l.w}
          height={l.h}
          rx={l.cornerRadius ?? 0}
          fill={fill}
          stroke={stroke}
          strokeWidth={l.strokeWidth || 2}
        />
      )}
    </g>
  );
}
