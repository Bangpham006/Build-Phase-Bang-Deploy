import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Maximize2,
  PanelLeft,
  PanelRight,
  ShieldAlert,
} from "lucide-react";
import { qcApi } from "../api/client";
import type {
  BBoxAnnotation,
  FrameDetail,
  FrameListItem,
  PaginatedFramesResponse,
} from "../types/qc";
import { BoundingBoxStage } from "../components/editor/BoundingBoxStage";
import { DefectActionPanel } from "../components/editor/DefectActionPanel";
import { TierBadge, ZincButton } from "../components/ui/Primitives";

export function TriageWorkstationPage({
  framesPage,
  selectedImageId,
  onSelectImageId,
  onPageChange,
  availableClasses,
  budgetPct,
  filterAppliedTick = 0,
  onFrameMutated,
}: {
  framesPage: PaginatedFramesResponse | null;
  selectedImageId: string | null;
  onSelectImageId: (id: string) => void;
  onPageChange: (nextPage: number) => void;
  availableClasses: string[];
  budgetPct: number;
  filterAppliedTick?: number;
  onFrameMutated: (note: string) => void;
}) {
  const [frameDetail, setFrameDetail] = useState<FrameDetail | null>(null);
  const [isLoadingFrame, setIsLoadingFrame] = useState(false);
  const [draftBoxes, setDraftBoxes] = useState<BBoxAnnotation[]>([]);
  const [selectedBoxId, setSelectedBoxId] = useState<number | null>(null);
  const [hoveredReasonIdx, setHoveredReasonIdx] = useState<number | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [zoomedInspectorMode, setZoomedInspectorMode] = useState<"raw" | "human" | "tool" | null>(null);

  // Collapsible panels so the main image canvas can expand to maximum size
  const [queueOpen, setQueueOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);

  useEffect(() => {
    if (filterAppliedTick > 0) {
      setQueueOpen(true);
    }
  }, [filterAppliedTick]);

  const items: FrameListItem[] = framesPage?.items ?? [];
  const totalPages = framesPage
    ? Math.max(1, Math.ceil(framesPage.total_filtered / framesPage.page_size))
    : 1;
  const curIdx = items.findIndex((i) => i.image_id === selectedImageId);

  useEffect(() => {
    setZoomedInspectorMode(null);
    setSelectedBoxId(null);
    setHoveredReasonIdx(null);
    setIsDirty(false);
    if (!selectedImageId) {
      setFrameDetail(null);
      return;
    }
    let cancelled = false;
    setIsLoadingFrame(true);
    qcApi
      .getFrame(selectedImageId)
      .then((d) => {
        if (cancelled) return;
        setFrameDetail(d);
        setDraftBoxes(d.annotations.map((b) => ({ ...b, bbox: [...b.bbox] })));
      })
      .catch((err) => console.error("Failed loading frame:", err))
      .finally(() => {
        if (!cancelled) setIsLoadingFrame(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedImageId]);

  const goNextFrame = () => {
    if (!framesPage || items.length === 0) return;
    if (curIdx >= 0 && curIdx < items.length - 1) {
      onSelectImageId(items[curIdx + 1].image_id);
    } else if (framesPage.page < totalPages) {
      onPageChange(framesPage.page + 1);
    }
  };

  const goPrevFrame = () => {
    if (!framesPage || items.length === 0) return;
    if (curIdx > 0) {
      onSelectImageId(items[curIdx - 1].image_id);
    } else if (framesPage.page > 1) {
      onPageChange(framesPage.page - 1);
    }
  };

  // Keyboard shortcuts: J/Right (Next), K/Left (Prev), Q/[ (Queue), ] (Panel), Esc (Close Lightbox), 1/2/3 (Inspector)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

      if (e.key === "Escape" && zoomedInspectorMode) {
        setZoomedInspectorMode(null);
        return;
      }
      if (e.key === "j" || e.key === "J" || e.key === "ArrowRight") {
        e.preventDefault();
        goNextFrame();
      } else if (e.key === "k" || e.key === "K" || e.key === "ArrowLeft") {
        e.preventDefault();
        goPrevFrame();
      } else if (e.key === "q" || e.key === "Q" || e.key === "[") {
        setQueueOpen((v) => !v);
      } else if (e.key === "]") {
        setPanelOpen((v) => !v);
      } else if (zoomedInspectorMode && (e.key === "1" || e.key === "2" || e.key === "3")) {
        setZoomedInspectorMode(e.key === "1" ? "raw" : e.key === "2" ? "human" : "tool");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  const handleSaveAndRescore = async () => {
    if (!frameDetail) return;
    setIsBusy(true);
    try {
      const res = await qcApi.saveAnnotations(
        frameDetail.image_id,
        draftBoxes,
        true,
        budgetPct
      );
      setFrameDetail(res.frame);
      setDraftBoxes(res.frame.annotations.map((b) => ({ ...b, bbox: [...b.bbox] })));
      setIsDirty(false);
      onFrameMutated(
        `Saved ${frameDetail.image_id}: Score ${res.rescore.old_risk_score.toFixed(1)} -> ${res.rescore.new_risk_score.toFixed(1)} (${res.rescore.rescore_ms}ms)`
      );
    } catch (err) {
      alert(`Save failed: ${(err as Error).message}`);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSmartFix = async (reasonIdx: number | null) => {
    if (!frameDetail) return;
    setIsBusy(true);
    try {
      if (isDirty) {
        await qcApi.saveAnnotations(frameDetail.image_id, draftBoxes, false, budgetPct);
      }
      const res = await qcApi.smartFix(frameDetail.image_id, reasonIdx, budgetPct);
      setFrameDetail(res.frame);
      setDraftBoxes(res.frame.annotations.map((b) => ({ ...b, bbox: [...b.bbox] })));
      setIsDirty(false);
      setSelectedBoxId(null);
      onFrameMutated(
        `Smart Fix on F#${frameDetail.cvat_frame}: Score ${res.rescore.old_risk_score.toFixed(1)} -> ${res.rescore.new_risk_score.toFixed(1)} (${res.rescore.rescore_ms}ms)`
      );
    } catch (err) {
      alert(`Smart Fix failed: ${(err as Error).message}`);
    } finally {
      setIsBusy(false);
    }
  };

  const handleResetOriginal = async () => {
    if (!frameDetail) return;
    setIsBusy(true);
    try {
      const res = await qcApi.resetFrame(frameDetail.image_id, budgetPct);
      setFrameDetail(res.frame);
      setDraftBoxes(res.frame.annotations.map((b) => ({ ...b, bbox: [...b.bbox] })));
      setIsDirty(false);
      setSelectedBoxId(null);
      onFrameMutated(`Reset ${frameDetail.image_id} back to original labels`);
    } finally {
      setIsBusy(false);
    }
  };

  const handleFeedback = async (verdict: string, dismissPatternKey?: string) => {
    if (!frameDetail) return;
    setIsBusy(true);
    try {
      const nextVerdict = frameDetail.reviewer_verdict === verdict && !dismissPatternKey ? "clear" : verdict;
      const res = await qcApi.submitFeedback(
        frameDetail.image_id,
        nextVerdict,
        budgetPct,
        dismissPatternKey
      );
      setFrameDetail(res.frame);
      onFrameMutated(
        dismissPatternKey
          ? `Suppressed false-alarm pattern '${dismissPatternKey}' across queue`
          : `Active Learning vote '${nextVerdict}' applied to ${frameDetail.image_id}`
      );
    } finally {
      setIsBusy(false);
    }
  };

  const isFocusMode = !queueOpen && !panelOpen;

  return (
    <div className="flex flex-col lg:flex-row gap-3 items-stretch">
      {/* Collapsible Left Prioritized Queue */}
      {queueOpen && (
        <div className="w-full lg:w-72 flex-shrink-0 rounded-xl border border-white/10 bg-[#10141d] flex flex-col overflow-hidden max-h-[82vh]">
          <div className="px-3 py-2 border-b border-white/10 bg-[#141923] flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-100">Hàng đợi ưu tiên [Q]</span>
            <span className="font-mono text-slate-400 tabular-nums">
              {framesPage?.total_filtered ?? 0} ảnh
            </span>
          </div>

          <div className="divide-y divide-white/5 overflow-y-auto flex-1">
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Không có ảnh nào khớp bộ lọc.
              </div>
            ) : (
              items.map((it) => {
                const active = it.image_id === selectedImageId;
                return (
                  <button
                    key={it.image_id}
                    type="button"
                    onClick={() => onSelectImageId(it.image_id)}
                    className={`w-full text-left p-2.5 transition-colors ${
                      active ? "bg-indigo-500/20 border-l-2 border-l-indigo-400" : "hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono font-semibold text-xs tabular-nums text-slate-100">
                        #{it.rank} · F{it.cvat_frame}
                      </span>
                      <TierBadge
                        tier={it.priority_tier}
                        score={it.risk_score}
                        isCleanOverride={it.issue_count === 0}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-1 mt-1 text-[11px] text-slate-400 font-mono">
                      <span className="truncate">{it.image_id}</span>
                      {it.is_edited && (
                        <span className="inline-flex items-center gap-0.5 text-indigo-300 font-semibold">
                          <Edit3 className="w-3 h-3" /> edited
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 mt-1.5">
                      <span className="px-1.5 py-0.2 rounded bg-black/40 border border-white/10 text-[10px] font-mono text-slate-300">
                        {it.annotator_id}
                      </span>
                      <span className="px-1.5 py-0.2 rounded bg-black/40 border border-white/10 text-[10px] font-mono tabular-nums text-slate-300">
                        {it.box_count}b · {it.issue_count} err
                      </span>
                      {it.issue_types.slice(0, 1).map((c) => (
                        <span
                          key={c}
                          className="px-1.5 py-0.2 rounded bg-black/40 border border-white/10 text-[10px] font-mono truncate max-w-[120px] text-amber-300"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {framesPage && totalPages > 1 && (
            <div className="px-3 py-2 border-t border-white/10 bg-[#141923] flex items-center justify-between text-xs">
              <ZincButton
                size="xs"
                disabled={framesPage.page <= 1}
                onClick={() => onPageChange(framesPage.page - 1)}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </ZincButton>
              <span className="font-mono tabular-nums text-slate-400">
                {framesPage.page} / {totalPages}
              </span>
              <ZincButton
                size="xs"
                disabled={framesPage.page >= totalPages}
                onClick={() => onPageChange(framesPage.page + 1)}
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </ZincButton>
            </div>
          )}
        </div>
      )}

      {/* Center Maximized Image Stage + Mini Nav + 3-Panel Crop Inspector */}
      <div className="flex-1 min-w-0 space-y-2.5">
        {/* Mini Navigation Bar (Canva design) */}
        <div className="h-9 px-2.5 rounded-xl border border-white/10 bg-[#141923] text-slate-200 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setQueueOpen((v) => !v)}
              title="Đóng/Mở hàng đợi [Q]"
              className={`w-7 h-7 rounded-md border flex items-center justify-center transition ${
                queueOpen
                  ? "border-indigo-400/50 bg-indigo-500/20 text-indigo-200"
                  : "border-white/10 bg-[#0d1118] text-slate-300 hover:bg-white/10"
              }`}
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-1 bg-[#0d1118] border border-white/10 rounded-md px-1.5 h-7">
              <button
                type="button"
                onClick={goPrevFrame}
                disabled={items.length === 0 || (curIdx <= 0 && (framesPage?.page ?? 1) <= 1)}
                title="Ảnh trước [K / ←]"
                className="px-1.5 py-0.5 rounded hover:bg-white/10 disabled:opacity-35 flex items-center gap-0.5 text-slate-200"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Prev</span>
              </button>
              <span className="font-mono text-[11px] tabular-nums px-1.5 text-slate-300">
                #{frameDetail?.rank ?? (curIdx >= 0 ? curIdx + 1 : 0)} / {framesPage?.total_filtered ?? 0}
              </span>
              <button
                type="button"
                onClick={goNextFrame}
                disabled={items.length === 0 || (curIdx >= items.length - 1 && (framesPage?.page ?? 1) >= totalPages)}
                title="Ảnh tiếp theo [J / →]"
                className="px-1.5 py-0.5 rounded hover:bg-white/10 disabled:opacity-35 flex items-center gap-0.5 text-slate-200"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {frameDetail && (
              <span className="hidden md:inline font-mono text-[11px] text-slate-400 truncate">
                {frameDetail.image_id} · F#{frameDetail.cvat_frame} · {frameDetail.domain} · {frameDetail.scene_attrs.weather}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (isFocusMode) {
                  setPanelOpen(true);
                } else {
                  setQueueOpen(false);
                  setPanelOpen(false);
                }
              }}
              title="Chế độ tập trung ảnh tối đa"
              className={`w-7 h-7 rounded-md border flex items-center justify-center transition ${
                isFocusMode
                  ? "border-indigo-400/50 bg-indigo-500/20 text-indigo-200"
                  : "border-white/10 bg-[#0d1118] text-slate-300 hover:bg-white/10"
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setPanelOpen((v) => !v)}
              title="Đóng/Mở panel lỗi []]"
              className={`h-7 px-2 rounded-md border flex items-center gap-1.5 transition ${
                panelOpen
                  ? "border-indigo-400/50 bg-indigo-500/20 text-indigo-200"
                  : "border-white/10 bg-[#0d1118] text-slate-300 hover:bg-white/10"
              }`}
            >
              <PanelRight className="w-3.5 h-3.5" />
              {frameDetail && frameDetail.reasons.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white font-mono text-[10px] font-semibold">
                  {frameDetail.reasons.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Main Canvas or Skeleton Loading */}
        {isLoadingFrame ? (
          <div className="h-[62vh] min-h-[420px] rounded-xl border border-white/10 bg-[#10141d] flex items-center justify-center text-xs text-slate-400 animate-pulse">
            Đang tải ảnh và phân tích nhãn...
          </div>
        ) : frameDetail ? (
          <>
            <BoundingBoxStage
              frame={frameDetail}
              availableClasses={availableClasses}
              draftBoxes={draftBoxes}
              onChangeDraftBoxes={(next) => {
                setDraftBoxes(next);
                setIsDirty(true);
              }}
              selectedBoxId={selectedBoxId}
              onSelectBoxId={setSelectedBoxId}
              hoveredReasonIdx={hoveredReasonIdx}
              isDirty={isDirty}
              isSaving={isBusy}
              onSaveAndRescore={handleSaveAndRescore}
              onResetOriginal={handleResetOriginal}
              onSmartFixReason={(idx) => handleSmartFix(idx)}
            />

            {/* Bottom 3-Panel Crop Inspector */}
            {(() => {
              const reason =
                hoveredReasonIdx !== null
                  ? frameDetail.reasons[hoveredReasonIdx] ?? null
                  : selectedBoxId !== null
                    ? frameDetail.reasons.find((r) => r.annotation_id === selectedBoxId) ?? null
                    : null;
              const box =
                selectedBoxId !== null
                  ? draftBoxes.find((b) => b.ann_id === selectedBoxId) ?? null
                  : reason?.annotation_id != null
                    ? draftBoxes.find((b) => b.ann_id === reason.annotation_id) ?? null
                    : null;
              const bbox = box?.bbox ?? reason?.bbox_hint ?? null;
              const imgW = frameDetail.width || 1280;
              const imgH = frameDetail.height || 720;

              if (!bbox) {
                return (
                  <div className="rounded-xl border border-white/10 bg-[#10141d] px-3 py-2 text-[11px] text-slate-400 flex items-center justify-between">
                    <span>Bảng soi 3 ô: Di chuột vào card lỗi hoặc chọn box trên ảnh để soi chi tiết 3 lớp.</span>
                    <span className="font-mono text-[10px]">
                      {imgW}×{imgH}px
                    </span>
                  </div>
                );
              }

              const [x1, y1, x2, y2] = bbox;
              const bw = Math.max(1, x2 - x1);
              const bh = Math.max(1, y2 - y1);
              const padX = Math.max(24, bw * 0.35);
              const padY = Math.max(24, bh * 0.35);
              const vx = Math.max(0, x1 - padX);
              const vy = Math.max(0, y1 - padY);
              const vw = Math.min(imgW - vx, bw + padX * 2);
              const vh = Math.min(imgH - vy, bh + padY * 2);

              const renderCropSvg = (mode: "raw" | "human" | "tool", className: string) => (
                <svg
                  viewBox={`${vx} ${vy} ${vw} ${vh}`}
                  className={className}
                  preserveAspectRatio="xMidYMid meet"
                >
                  <image href={frameDetail.image_url} x={0} y={0} width={imgW} height={imgH} />
                  {mode === "human" &&
                    draftBoxes.map((b) => (
                      <rect
                        key={`h-${b.ann_id}`}
                        x={b.bbox[0]}
                        y={b.bbox[1]}
                        width={Math.max(1, b.bbox[2] - b.bbox[0])}
                        height={Math.max(1, b.bbox[3] - b.bbox[1])}
                        fill="none"
                        stroke={b.ann_id === box?.ann_id ? "#22d3ee" : "#38bdf8"}
                        strokeWidth={Math.max(1.5, Math.min(vw, vh) * 0.015)}
                      />
                    ))}
                  {mode === "tool" && (
                    <>
                      {frameDetail.consensus_predictions?.map((p) => (
                        <rect
                          key={`t-${p.pred_id}`}
                          x={p.bbox[0]}
                          y={p.bbox[1]}
                          width={Math.max(1, p.bbox[2] - p.bbox[0])}
                          height={Math.max(1, p.bbox[3] - p.bbox[1])}
                          fill="none"
                          stroke="#10b981"
                          strokeDasharray="4 2"
                          strokeWidth={Math.max(1.5, Math.min(vw, vh) * 0.015)}
                        />
                      ))}
                      {reason?.bbox_hint && (
                        <rect
                          x={reason.bbox_hint[0]}
                          y={reason.bbox_hint[1]}
                          width={Math.max(1, reason.bbox_hint[2] - reason.bbox_hint[0])}
                          height={Math.max(1, reason.bbox_hint[3] - reason.bbox_hint[1])}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth={Math.max(1.8, Math.min(vw, vh) * 0.018)}
                        />
                      )}
                    </>
                  )}
                </svg>
              );

              const panels: { mode: "raw" | "human" | "tool"; keyHint: string; title: string; badge: string }[] = [
                { mode: "raw", keyHint: "1", title: "Ảnh gốc", badge: "Raw" },
                { mode: "human", keyHint: "2", title: "Nhãn người gán", badge: `${draftBoxes.length} box` },
                { mode: "tool", keyHint: "3", title: "Tool phát hiện", badge: reason ? reason.issue_type : "Model" },
              ];

              return (
                <>
                  <div className="rounded-xl border border-white/10 bg-[#10141d] p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-100">
                          {box ? `${box.category} #${box.ann_id}` : reason?.target_class ?? "Vùng nghi ngờ"}
                        </span>
                        {reason && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono text-[10px]">
                            {reason.issue_type}
                          </span>
                        )}
                        <span className="font-mono text-[11px] text-slate-400">
                          {Math.round(bw)}×{Math.round(bh)}px
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400">Bấm vào từng ô để phóng to</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {panels.map((p) => (
                        <button
                          key={p.mode}
                          type="button"
                          onClick={() => setZoomedInspectorMode(p.mode)}
                          className="group text-left rounded-lg border border-white/10 bg-black/60 hover:border-indigo-400/70 transition overflow-hidden"
                        >
                          <div className="px-2 py-1 bg-[#141923] border-b border-white/10 flex items-center justify-between text-[10px]">
                            <span className="font-medium text-slate-200 flex items-center gap-1.5">
                              <kbd className="px-1 rounded bg-black/40 text-slate-400 font-mono">{p.keyHint}</kbd>
                              {p.title}
                            </span>
                            <span className="font-mono text-slate-400 truncate max-w-[90px]">{p.badge}</span>
                          </div>
                          <div className="h-24 w-full bg-black">
                            {renderCropSvg(p.mode, "w-full h-full")}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {zoomedInspectorMode && (
                    <div
                      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
                      onClick={() => setZoomedInspectorMode(null)}
                    >
                      <div
                        className="w-full max-w-3xl rounded-xl border border-white/15 bg-[#141923] p-3 space-y-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {panels.map((p) => (
                              <button
                                key={p.mode}
                                type="button"
                                onClick={() => setZoomedInspectorMode(p.mode)}
                                className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                                  zoomedInspectorMode === p.mode
                                    ? "bg-indigo-500 text-white"
                                    : "bg-[#0d1118] text-slate-300 hover:bg-white/10"
                                }`}
                              >
                                {p.keyHint}. {p.title}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => setZoomedInspectorMode(null)}
                            className="px-2.5 py-1 rounded-md bg-[#0d1118] text-xs text-slate-200 hover:bg-white/10"
                          >
                            Đóng [Esc]
                          </button>
                        </div>
                        <div className="h-[60vh] w-full rounded-lg border border-white/10 bg-black overflow-hidden">
                          {renderCropSvg(zoomedInspectorMode, "w-full h-full")}
                        </div>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </>
        ) : (
          <div className="h-[62vh] min-h-[420px] rounded-xl border border-white/10 bg-[#10141d] flex items-center justify-center text-xs text-slate-400">
            Chọn một ảnh từ hàng đợi để bắt đầu kiểm tra và sửa box.
          </div>
        )}
      </div>

      {/* Collapsible Right Defect Panel OR Collapsed Edge Rail */}
      {panelOpen ? (
        <div className="w-full lg:w-80 flex-shrink-0 min-w-0">
          {frameDetail && (
            <DefectActionPanel
              frame={frameDetail}
              isBusy={isBusy}
              onHoverReason={setHoveredReasonIdx}
              onSelectBoxId={setSelectedBoxId}
              onSmartFixReason={(idx) => handleSmartFix(idx)}
              onSmartFixAll={() => handleSmartFix(null)}
              onFeedback={handleFeedback}
            />
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          title="Mở panel lỗi []]"
          className="hidden lg:flex w-11 flex-shrink-0 rounded-xl border border-white/10 bg-[#10141d] hover:bg-white/5 flex-col items-center py-3 gap-2 text-slate-300"
        >
          <ShieldAlert className="w-4 h-4 text-rose-400" />
          <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white font-mono text-[10px] font-semibold">
            {frameDetail?.reasons.length ?? 0}
          </span>
        </button>
      )}
    </div>
  );
}
