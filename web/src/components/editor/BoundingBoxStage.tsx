import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Eye,
  Maximize2,
  MousePointer,
  PlusSquare,
  RotateCcw,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { BBoxAnnotation, FrameDetail } from "../../types/qc";
import { ZincButton } from "../ui/Primitives";

const CLASS_HEX: Record<string, string> = {
  car: "#38bdf8",
  truck: "#f59e0b",
  bus: "#c084fc",
  pedestrian: "#22c55e",
  rider: "#fb923c",
  motorcycle: "#f472b6",
  bicycle: "#a3e635",
  "traffic sign": "#eab308",
  "traffic light": "#fb7185",
  train: "#94a3b8",
};

type DragState =
  | {
      kind: "move";
      annId: number;
      orig: [number, number, number, number];
      startX: number;
      startY: number;
    }
  | {
      kind: "resize";
      annId: number;
      handle: string;
      orig: [number, number, number, number];
      startX: number;
      startY: number;
    }
  | {
      kind: "draw";
      startX: number;
      startY: number;
      curX: number;
      curY: number;
    }
  | {
      kind: "pan";
      startClientX: number;
      startClientY: number;
      origVx: number;
      origVy: number;
    };

export function BoundingBoxStage({
  frame,
  availableClasses,
  draftBoxes,
  onChangeDraftBoxes,
  selectedBoxId,
  onSelectBoxId,
  hoveredReasonIdx,
  isDirty,
  isSaving,
  onSaveAndRescore,
  onResetOriginal,
  onSmartFixReason,
}: {
  frame: FrameDetail;
  availableClasses: string[];
  draftBoxes: BBoxAnnotation[];
  onChangeDraftBoxes: (next: BBoxAnnotation[], pushHistory?: boolean) => void;
  selectedBoxId: number | null;
  onSelectBoxId: (id: number | null) => void;
  hoveredReasonIdx: number | null;
  isDirty: boolean;
  isSaving: boolean;
  onSaveAndRescore: () => void;
  onResetOriginal: () => void;
  onSmartFixReason: (reasonIdx: number) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [toolMode, setToolMode] = useState<"select" | "draw">("select");
  const [drawClass, setDrawClass] = useState<string>("car");
  const [showAllBoxes, setShowAllBoxes] = useState(true);
  const [showModelOverlay, setShowModelOverlay] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [undoStack, setUndoStack] = useState<BBoxAnnotation[][]>([]);

  const imgW = frame.width || 1280;
  const imgH = frame.height || 720;
  const [viewBox, setViewBox] = useState({ vx: 0, vy: 0, vw: imgW, vh: imgH });
  const viewBoxRef = useRef(viewBox);
  viewBoxRef.current = viewBox;
  const manualZoomRef = useRef(false);
  const animRef = useRef<number | null>(null);

  const animateViewBox = (target: { vx: number; vy: number; vw: number; vh: number }) => {
    if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    const start = { ...viewBoxRef.current };
    const t0 = performance.now();
    const dur = 180;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur);
      const ease = 1 - Math.pow(1 - t, 3);
      setViewBox({
        vx: start.vx + (target.vx - start.vx) * ease,
        vy: start.vy + (target.vy - start.vy) * ease,
        vw: start.vw + (target.vw - start.vw) * ease,
        vh: start.vh + (target.vh - start.vh) * ease,
      });
      if (t < 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        animRef.current = null;
      }
    };
    animRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    manualZoomRef.current = false;
    setViewBox({ vx: 0, vy: 0, vw: frame.width || 1280, vh: frame.height || 720 });
    setUndoStack([]);
    setToolMode("select");
  }, [frame.image_id, frame.width, frame.height]);

  // Smooth auto-zoom onto hovered defect card; lock zoom if user clicked to select a box!
  useEffect(() => {
    if (hoveredReasonIdx === null) {
      if (!manualZoomRef.current && selectedBoxId === null) {
        const timer = window.setTimeout(() => {
          animateViewBox({ vx: 0, vy: 0, vw: imgW, vh: imgH });
        }, 90);
        return () => window.clearTimeout(timer);
      }
      return;
    }
    const r = frame.reasons.find((x) => x.index === hoveredReasonIdx);
    if (!r) return;
    let tb: number[] | null = r.bbox_hint ? [...r.bbox_hint] : null;
    if (!tb && r.annotation_id !== null) {
      const found = draftBoxes.find((b) => b.ann_id === r.annotation_id);
      if (found) tb = [...found.bbox];
    }
    if (!tb) return;

    const [bx1, by1, bx2, by2] = tb;
    const bw = Math.max(12, bx2 - bx1);
    const bh = Math.max(12, by2 - by1);
    const cx = (bx1 + bx2) / 2;
    const cy = (by1 + by2) / 2;
    const aspect = imgW / Math.max(1, imgH);
    const pad = Math.max(60, bw * 1.1, bh * 1.1);
    let targetVw = Math.max(240, bw + pad * 2, (bh + pad * 2) * aspect);
    targetVw = Math.min(imgW, targetVw);
    const targetVh = targetVw / aspect;
    const vx = Math.max(0, Math.min(imgW - targetVw, cx - targetVw / 2));
    const vy = Math.max(0, Math.min(imgH - targetVh, cy - targetVh / 2));
    manualZoomRef.current = false;
    animateViewBox({ vx, vy, vw: targetVw, vh: targetVh });
  }, [hoveredReasonIdx, selectedBoxId, imgW, imgH]);

  const zoom = imgW / Math.max(1, viewBox.vw);

  const pushHistory = (snapshot: BBoxAnnotation[]) => {
    setUndoStack((prev) => [...prev.slice(-24), snapshot.map((b) => ({ ...b, bbox: [...b.bbox] }))]);
  };

  const handleUndo = () => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      onChangeDraftBoxes(last, false);
      return prev.slice(0, -1);
    });
  };

  const handleDeleteSelected = () => {
    if (selectedBoxId === null) return;
    pushHistory(draftBoxes);
    onChangeDraftBoxes(
      draftBoxes.filter((b) => b.ann_id !== selectedBoxId),
      false
    );
    onSelectBoxId(null);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        setSpacePressed(true);
      } else if (e.key === "n" || e.key === "N") {
        setToolMode("draw");
      } else if (e.key === "Escape") {
        setToolMode("select");
        onSelectBoxId(null);
      } else if (e.key === "m" || e.key === "M") {
        setShowModelOverlay((v) => !v);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        handleDeleteSelected();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        onSaveAndRescore();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePressed(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  });

  const clientToImage = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const rx = (clientX - rect.left) / Math.max(1, rect.width);
    const ry = (clientY - rect.top) / Math.max(1, rect.height);
    return {
      x: Math.max(0, Math.min(imgW, viewBox.vx + rx * viewBox.vw)),
      y: Math.max(0, Math.min(imgH, viewBox.vy + ry * viewBox.vh)),
    };
  };

  const zoomBy = (factor: number, centerImgX?: number, centerImgY?: number) => {
    manualZoomRef.current = true;
    setViewBox((prev) => {
      const nextVw = Math.max(imgW / 5.5, Math.min(imgW, prev.vw / factor));
      const nextVh = (nextVw / imgW) * imgH;
      const cx = centerImgX ?? prev.vx + prev.vw / 2;
      const cy = centerImgY ?? prev.vy + prev.vh / 2;
      const rx = (cx - prev.vx) / prev.vw;
      const ry = (cy - prev.vy) / prev.vh;
      const vx = Math.max(0, Math.min(imgW - nextVw, cx - rx * nextVw));
      const vy = Math.max(0, Math.min(imgH - nextVh, cy - ry * nextVh));
      return { vx, vy, vw: nextVw, vh: nextVh };
    });
  };

  const onWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const pt = clientToImage(e.clientX, e.clientY);
    zoomBy(e.deltaY < 0 ? 1.18 : 1 / 1.18, pt.x, pt.y);
  };

  const onMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (spacePressed || e.button === 1) {
      e.preventDefault();
      setDrag({
        kind: "pan",
        startClientX: e.clientX,
        startClientY: e.clientY,
        origVx: viewBox.vx,
        origVy: viewBox.vy,
      });
      return;
    }

    const pt = clientToImage(e.clientX, e.clientY);
    if (toolMode === "draw") {
      setDrag({ kind: "draw", startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y });
      return;
    }

    const target = e.target as Element;
    const handleAttr = target.getAttribute("data-handle");
    if (handleAttr && selectedBoxId !== null) {
      const sel = draftBoxes.find((b) => b.ann_id === selectedBoxId);
      if (sel) {
        pushHistory(draftBoxes);
        setDrag({
          kind: "resize",
          annId: sel.ann_id,
          handle: handleAttr,
          orig: [...sel.bbox],
          startX: pt.x,
          startY: pt.y,
        });
        return;
      }
    }

    const hintGroup = target.closest("[data-hint-ridx]");
    if (hintGroup) {
      const ridx = Number(hintGroup.getAttribute("data-hint-ridx"));
      onSmartFixReason(ridx);
      return;
    }

    const boxGroup = target.closest("[data-box-id]");
    if (boxGroup) {
      const bid = Number(boxGroup.getAttribute("data-box-id"));
      onSelectBoxId(bid);
      const found = draftBoxes.find((b) => b.ann_id === bid);
      if (found) {
        pushHistory(draftBoxes);
        setDrag({
          kind: "move",
          annId: bid,
          orig: [...found.bbox],
          startX: pt.x,
          startY: pt.y,
        });
      }
      return;
    }

    onSelectBoxId(null);
  };

  useEffect(() => {
    if (!drag) return;
    const onMove = (e: MouseEvent) => {
      if (drag.kind === "pan") {
        const svg = svgRef.current;
        if (!svg) return;
        const rect = svg.getBoundingClientRect();
        const dx = ((e.clientX - drag.startClientX) / Math.max(1, rect.width)) * viewBox.vw;
        const dy = ((e.clientY - drag.startClientY) / Math.max(1, rect.height)) * viewBox.vh;
        setViewBox((prev) => ({
          ...prev,
          vx: Math.max(0, Math.min(imgW - prev.vw, drag.origVx - dx)),
          vy: Math.max(0, Math.min(imgH - prev.vh, drag.origVy - dy)),
        }));
        return;
      }

      const pt = clientToImage(e.clientX, e.clientY);
      if (drag.kind === "draw") {
        setDrag({ ...drag, curX: pt.x, curY: pt.y });
        return;
      }

      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;

      if (drag.kind === "move") {
        const w = drag.orig[2] - drag.orig[0];
        const h = drag.orig[3] - drag.orig[1];
        const nx1 = Math.max(0, Math.min(imgW - w, drag.orig[0] + dx));
        const ny1 = Math.max(0, Math.min(imgH - h, drag.orig[1] + dy));
        onChangeDraftBoxes(
          draftBoxes.map((b) =>
            b.ann_id === drag.annId
              ? { ...b, bbox: [nx1, ny1, nx1 + w, ny1 + h] }
              : b
          ),
          false
        );
      } else if (drag.kind === "resize") {
        let [x1, y1, x2, y2] = drag.orig;
        if (drag.handle.includes("w")) x1 = Math.min(x2 - 6, Math.max(0, x1 + dx));
        if (drag.handle.includes("e")) x2 = Math.max(x1 + 6, Math.min(imgW, x2 + dx));
        if (drag.handle.includes("n")) y1 = Math.min(y2 - 6, Math.max(0, y1 + dy));
        if (drag.handle.includes("s")) y2 = Math.max(y1 + 6, Math.min(imgH, y2 + dy));
        onChangeDraftBoxes(
          draftBoxes.map((b) => (b.ann_id === drag.annId ? { ...b, bbox: [x1, y1, x2, y2] } : b)),
          false
        );
      }
    };

    const onUp = () => {
      if (drag.kind === "draw") {
        const x1 = Math.min(drag.startX, drag.curX);
        const y1 = Math.min(drag.startY, drag.curY);
        const x2 = Math.max(drag.startX, drag.curX);
        const y2 = Math.max(drag.startY, drag.curY);
        if (x2 - x1 >= 8 && y2 - y1 >= 8) {
          pushHistory(draftBoxes);
          const nextId = draftBoxes.reduce((m, b) => Math.max(m, b.ann_id), 90000) + 1;
          const created: BBoxAnnotation = {
            ann_id: nextId,
            category: drawClass,
            bbox: [
              Math.round(x1 * 10) / 10,
              Math.round(y1 * 10) / 10,
              Math.round(x2 * 10) / 10,
              Math.round(y2 * 10) / 10,
            ],
            occluded: false,
            truncated: false,
          };
          onChangeDraftBoxes([...draftBoxes, created], false);
          onSelectBoxId(nextId);
        }
        setToolMode("select");
      }
      setDrag(null);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  });

  const suspectIds = new Set(
    frame.reasons.filter((r) => r.annotation_id !== null).map((r) => r.annotation_id as number)
  );
  const hoveredReason =
    hoveredReasonIdx !== null ? frame.reasons.find((r) => r.index === hoveredReasonIdx) : null;
  const selectedBox = draftBoxes.find((b) => b.ann_id === selectedBoxId) || null;
  const uScale = 1 / zoom;

  return (
    <div className="rounded-xl border border-white/10 bg-[#10141d] flex flex-col overflow-hidden">
      {/* Top Canvas Toolbar */}
      <div className="px-3 py-2 border-b border-white/10 bg-[#141923] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setToolMode("select")}
            title="Select / Edit"
            className={`h-7 px-2 rounded-md border text-xs flex items-center gap-1 transition ${
              toolMode === "select"
                ? "bg-indigo-500/25 border-indigo-400/50 text-indigo-200"
                : "bg-[#0d1118] border-white/10 text-slate-300 hover:bg-white/5"
            }`}
          >
            <MousePointer className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => setToolMode("draw")}
            className={`h-7 px-2.5 rounded-md border text-xs flex items-center gap-1.5 transition ${
              toolMode === "draw"
                ? "bg-indigo-500/25 border-indigo-400/50 text-indigo-200"
                : "bg-[#0d1118] border-white/10 text-slate-300 hover:bg-white/5"
            }`}
          >
            <PlusSquare className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Draw</span>
            <kbd className="px-1 rounded bg-black/40 text-[10px] font-mono text-slate-400">N</kbd>
          </button>

          <select
            value={drawClass}
            onChange={(e) => setDrawClass(e.target.value)}
            title="Class khi vẽ box mới"
            className="h-7 px-2 rounded-md border border-white/10 bg-[#0d1118] text-xs font-mono text-slate-200 outline-none"
          >
            {availableClasses.map((c) => (
              <option key={c} value={c} className="bg-[#141923]">
                {c}
              </option>
            ))}
          </select>

          <div className="h-4 w-px bg-white/10 mx-0.5" />

          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            title="Undo [Ctrl+Z]"
            className="h-7 px-2 rounded-md border border-white/10 bg-[#0d1118] text-slate-300 hover:bg-white/5 disabled:opacity-35 flex items-center"
          >
            <Undo2 className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => setShowModelOverlay((v) => !v)}
            title="Hiện/ẩn dự đoán model [M]"
            className={`h-7 px-2.5 rounded-md border text-xs flex items-center gap-1.5 transition ${
              showModelOverlay
                ? "bg-indigo-500/20 border-indigo-400/50 text-indigo-200"
                : "bg-[#0d1118] border-white/10 text-slate-300 hover:bg-white/5"
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Dự đoán [{frame.consensus_predictions?.length ?? 0}]</span>
            <kbd className="px-1 rounded bg-black/40 text-[10px] font-mono text-slate-400">M</kbd>
          </button>

          <button
            type="button"
            onClick={() => setShowAllBoxes((v) => !v)}
            title="Hiện/ẩn toàn bộ box người gán"
            className={`h-7 px-2 rounded-md border text-xs font-mono transition ${
              showAllBoxes
                ? "bg-white/10 border-white/20 text-slate-200"
                : "bg-[#0d1118] border-white/10 text-slate-400"
            }`}
          >
            All ({draftBoxes.length})
          </button>

          {frame.is_edited && (
            <button
              type="button"
              onClick={onResetOriginal}
              title="Khôi phục về nhãn gốc"
              className="h-7 px-2.5 rounded-md border border-white/10 bg-[#0d1118] hover:bg-white/5 text-xs text-slate-300 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Về nhãn gốc</span>
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={isSaving}
          onClick={onSaveAndRescore}
          className="h-7 px-3 rounded-md bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 shadow-sm transition"
        >
          <Check className="w-3.5 h-3.5" strokeWidth={2.25} />
          <span>{isSaving ? "Đang lưu..." : isDirty ? "Save & Rescore*" : "Save & Rescore"}</span>
          <kbd className="px-1 rounded bg-black/25 text-[10px] font-mono">^S</kbd>
        </button>
      </div>

      {/* Native HD Interactive SVG Viewport */}
      <div className="relative bg-[#070a10] select-none overflow-hidden flex items-center justify-center">
        <div className="pointer-events-none absolute top-2.5 left-3 z-10 px-2 py-0.5 rounded bg-black/55 backdrop-blur-sm text-[11px] text-slate-300/90">
          Lăn chuột để zoom · Space + kéo để di chuyển
        </div>

        {/* Floating Bottom-Right Zoom Pill */}
        <div className="absolute bottom-2.5 right-3 z-10 flex items-center gap-1 px-2 py-1 rounded-lg border border-white/15 bg-[#141923]/90 backdrop-blur-sm text-xs text-slate-200 shadow-lg">
          <button
            type="button"
            onClick={() => zoomBy(0.8)}
            title="Thu nhỏ"
            className="w-6 h-6 rounded hover:bg-white/10 flex items-center justify-center"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[11px] tabular-nums w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => zoomBy(1.25)}
            title="Phóng to"
            className="w-6 h-6 rounded hover:bg-white/10 flex items-center justify-center"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          {zoom > 1.02 && (
            <button
              type="button"
              onClick={() => {
                manualZoomRef.current = false;
                setViewBox({ vx: 0, vy: 0, vw: imgW, vh: imgH });
              }}
              title="Reset zoom"
              className="w-6 h-6 rounded hover:bg-white/10 flex items-center justify-center text-indigo-300"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <svg
          ref={svgRef}
          viewBox={`${viewBox.vx} ${viewBox.vy} ${viewBox.vw} ${viewBox.vh}`}
          onWheel={onWheel}
          onMouseDown={onMouseDown}
          className={`w-full h-auto block max-h-[62vh] min-h-[420px] ${
            spacePressed ? "cursor-grab" : toolMode === "draw" ? "cursor-crosshair" : "cursor-default"
          }`}
        >
          <image
            href={frame.image_url}
            x={0}
            y={0}
            width={imgW}
            height={imgH}
            preserveAspectRatio="none"
          />

          {/* Optional Model Ensemble Prediction Overlay */}
          {showModelOverlay &&
            frame.consensus_predictions.map((p) => {
              const [x1, y1, x2, y2] = p.bbox;
              return (
                <g key={`pred-${p.pred_id}`} className="pointer-events-none">
                  <rect
                    x={x1}
                    y={y1}
                    width={Math.max(2, x2 - x1)}
                    height={Math.max(2, y2 - y1)}
                    fill="none"
                    stroke="#22d3ee"
                    strokeWidth={1.8 * uScale}
                    strokeDasharray={`${5 * uScale} ${4 * uScale}`}
                  />
                  <text
                    x={x1 + 3 * uScale}
                    y={Math.min(imgH - 4, y2 - 4 * uScale)}
                    fill="#22d3ee"
                    fontSize={11 * uScale}
                    fontFamily="monospace"
                    fontWeight={700}
                  >
                    {p.category} {(p.confidence * 100).toFixed(0)}% ({p.votes}v)
                  </text>
                </g>
              );
            })}

          {/* Human Bounding Boxes */}
          {draftBoxes.map((ann) => {
            const isSuspect = suspectIds.has(ann.ann_id);
            const isSelected = ann.ann_id === selectedBoxId;
            const isHovered = hoveredReason?.annotation_id === ann.ann_id;
            if (!showAllBoxes && !isSuspect && !isSelected) return null;

            const [x1, y1, x2, y2] = ann.bbox;
            const w = Math.max(3, x2 - x1);
            const h = Math.max(3, y2 - y1);
            const col = isHovered
              ? "#fde047"
              : isSuspect
              ? "#ff453a"
              : CLASS_HEX[ann.category] || "#38bdf8";
            const sw = (isHovered ? 4.0 : isSelected ? 3.4 : isSuspect ? 2.9 : 1.2) * uScale;
            const fill = isHovered
              ? "rgba(250,204,21,0.26)"
              : isSelected
              ? "rgba(56,189,248,0.18)"
              : isSuspect
              ? "rgba(255,69,58,0.20)"
              : "rgba(0,0,0,0.01)";
            const hasAttrFlag = Boolean(ann.occluded || ann.truncated);
            const boxOpacity = isSuspect || isSelected || isHovered ? 1 : hasAttrFlag ? 0.68 : 0.42;
            const attrFlags = `${ann.occluded ? " [occ]" : ""}${ann.truncated ? " [trunc]" : ""}`;
            const tag = `${isSuspect ? "! " : ""}#${ann.ann_id} ${ann.category}${attrFlags}`;
            const dashPattern = isSuspect
              ? `${8 * uScale} ${4 * uScale}`
              : ann.occluded && ann.truncated
              ? `${5 * uScale} ${3 * uScale} ${2 * uScale} ${3 * uScale}`
              : ann.occluded
              ? `${6 * uScale} ${4 * uScale}`
              : ann.truncated
              ? `${3 * uScale} ${3 * uScale}`
              : undefined;
            const tagH = 18 * uScale;
            const tagW = Math.min(260 * uScale, (tag.length * 7.4 + 12) * uScale);
            const tagY = y1 > tagH + 2 ? y1 - tagH : y1;

            return (
              <g
                key={ann.ann_id}
                data-box-id={ann.ann_id}
                className="cursor-move"
                opacity={boxOpacity}
                style={
                  isHovered
                    ? { filter: "drop-shadow(0 0 8px rgba(250,204,21,0.95))" }
                    : isSuspect
                    ? { filter: "drop-shadow(0 0 5px rgba(255,69,58,0.85))" }
                    : undefined
                }
              >
                <rect
                  x={x1}
                  y={y1}
                  width={w}
                  height={h}
                  fill={fill}
                  stroke={col}
                  strokeWidth={sw}
                  strokeDasharray={dashPattern}
                  className={isSuspect ? "suspect-dash" : undefined}
                />
                {(isSelected || isSuspect || isHovered || zoom >= 1.6) && (
                  <>
                    <rect x={x1} y={tagY} width={tagW} height={tagH} rx={2.5 * uScale} fill={col} />
                    <text
                      x={x1 + 4 * uScale}
                      y={tagY + 13 * uScale}
                      fill="#09090b"
                      fontSize={11.5 * uScale}
                      fontFamily="monospace"
                      fontWeight={700}
                    >
                      {tag}
                    </text>
                  </>
                )}
              </g>
            );
          })}

          {/* Missing Object & Accidental Deletion Ghost Hints (Click to 1-Click Insert!) */}
          {frame.reasons
            .filter((r) => r.annotation_id === null && r.bbox_hint !== null)
            .map((r) => {
              const [x1, y1, x2, y2] = r.bbox_hint as [number, number, number, number];
              const isHov = hoveredReason?.index === r.index;
              const tagH = 19 * uScale;
              return (
                <g
                  key={`hint-${r.index}`}
                  data-hint-ridx={r.index}
                  className="cursor-pointer"
                  style={{
                    filter: isHov
                      ? "drop-shadow(0 0 9px rgba(250,204,21,1))"
                      : "drop-shadow(0 0 5px rgba(250,204,21,0.85))",
                  }}
                >
                  <rect
                    x={x1}
                    y={y1}
                    width={Math.max(6, x2 - x1)}
                    height={Math.max(6, y2 - y1)}
                    fill={isHov ? "rgba(250,204,21,0.34)" : "rgba(250,204,21,0.22)"}
                    stroke="#facc15"
                    strokeWidth={(isHov ? 4.0 : 2.9) * uScale}
                    strokeDasharray={`${7 * uScale} ${4 * uScale}`}
                    className="suspect-dash"
                  />
                  <rect
                    x={x1}
                    y={Math.max(0, y1 - tagH)}
                    width={185 * uScale}
                    height={tagH}
                    rx={2.5 * uScale}
                    fill="#facc15"
                  />
                  <text
                    x={x1 + 5 * uScale}
                    y={Math.max(13 * uScale, y1 - 5 * uScale)}
                    fill="#09090b"
                    fontSize={11.5 * uScale}
                    fontFamily="monospace"
                    fontWeight={700}
                  >
                    + {r.issue_type === "ACCIDENTAL_DELETION" ? "RESTORE" : "ADD"}: {r.target_class}
                  </text>
                </g>
              );
            })}

          {/* 8 Resize Handles on Selected Box */}
          {selectedBox &&
            (() => {
              const [x1, y1, x2, y2] = selectedBox.bbox;
              const mx = (x1 + x2) / 2;
              const my = (y1 + y2) / 2;
              const hs = 10 * uScale;
              const pts: [string, number, number][] = [
                ["nw", x1, y1],
                ["n", mx, y1],
                ["ne", x2, y1],
                ["e", x2, my],
                ["se", x2, y2],
                ["s", mx, y2],
                ["sw", x1, y2],
                ["w", x1, my],
              ];
              return pts.map(([dir, hx, hy]) => (
                <rect
                  key={dir}
                  data-handle={dir}
                  x={hx - hs / 2}
                  y={hy - hs / 2}
                  width={hs}
                  height={hs}
                  rx={1.5 * uScale}
                  fill="#fafafa"
                  stroke="#09090b"
                  strokeWidth={1.8 * uScale}
                  className="cursor-pointer"
                />
              ));
            })()}

          {/* Active Draw Preview Rectangle */}
          {drag?.kind === "draw" && (
            <rect
              x={Math.min(drag.startX, drag.curX)}
              y={Math.min(drag.startY, drag.curY)}
              width={Math.abs(drag.curX - drag.startX)}
              height={Math.abs(drag.curY - drag.startY)}
              fill="rgba(56,189,248,0.20)"
              stroke="#38bdf8"
              strokeWidth={2.4 * uScale}
              strokeDasharray={`${6 * uScale} ${4 * uScale}`}
            />
          )}
        </svg>
      </div>

      {/* Bottom Selected Box Direct Attribute & Coordinate Inspector Bar */}
      <div className="px-3 py-2 border-t border-border bg-muted/30 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">Box:</span>
          <span className="font-mono font-semibold">
            {selectedBox ? `#${selectedBox.ann_id}` : "None (click box)"}
          </span>

          <select
            disabled={!selectedBox}
            value={selectedBox?.category || "car"}
            onChange={(e) => {
              if (!selectedBox) return;
              pushHistory(draftBoxes);
              onChangeDraftBoxes(
                draftBoxes.map((b) =>
                  b.ann_id === selectedBox.ann_id ? { ...b, category: e.target.value } : b
                ),
                false
              );
            }}
            className="h-7 px-2 rounded border border-border bg-background font-mono text-xs disabled:opacity-45"
          >
            {availableClasses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1 cursor-pointer select-none">
            <input
              type="checkbox"
              disabled={!selectedBox}
              checked={!!selectedBox?.occluded}
              onChange={(e) => {
                if (!selectedBox) return;
                pushHistory(draftBoxes);
                onChangeDraftBoxes(
                  draftBoxes.map((b) =>
                    b.ann_id === selectedBox.ann_id ? { ...b, occluded: e.target.checked } : b
                  ),
                  false
                );
              }}
              className="accent-primary"
            />
            <span>occluded</span>
          </label>

          <label className="inline-flex items-center gap-1 cursor-pointer select-none">
            <input
              type="checkbox"
              disabled={!selectedBox}
              checked={!!selectedBox?.truncated}
              onChange={(e) => {
                if (!selectedBox) return;
                pushHistory(draftBoxes);
                onChangeDraftBoxes(
                  draftBoxes.map((b) =>
                    b.ann_id === selectedBox.ann_id ? { ...b, truncated: e.target.checked } : b
                  ),
                  false
                );
              }}
              className="accent-primary"
            />
            <span>truncated</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-muted-foreground tabular-nums">
            {selectedBox
              ? `[${selectedBox.bbox.map((v) => Math.round(v)).join(", ")}]`
              : `${imgW}x${imgH} · Wheel Zoom · Space+Drag Pan`}
          </span>
          <ZincButton
            size="xs"
            variant="destructive"
            disabled={!selectedBox}
            onClick={handleDeleteSelected}
            title="Delete selected box [Del]"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Delete</span>
          </ZincButton>
        </div>
      </div>
    </div>
  );
}
