import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Database,
  Download,
  Flag,
  HelpCircle,
  Moon,
  SlidersHorizontal,
  Sun,
} from "lucide-react";
import type { DatasetInfo, SliceMode, WorkspaceSummary } from "../../types/qc";

export function TopHeaderBar({
  datasets,
  activeDatasetId,
  onSwitchDataset,
  sliceMode,
  onChangeSliceMode,
  budgetPct,
  onChangeBudgetPct,
  minRiskScore,
  onChangeMinRiskScore,
  summary,
  activeFilterCount,
  filtersOpen,
  onToggleFilters,
  onOpenShortcuts,
  darkMode,
  onToggleDark,
}: {
  datasets: DatasetInfo[];
  activeDatasetId: string;
  onSwitchDataset: (id: string) => void;
  sliceMode: SliceMode;
  onChangeSliceMode: (m: SliceMode) => void;
  budgetPct: number;
  onChangeBudgetPct: (p: number) => void;
  minRiskScore: number;
  onChangeMinRiskScore: (s: number) => void;
  summary: WorkspaceSummary | null;
  activeFilterCount: number;
  filtersOpen: boolean;
  onToggleFilters: () => void;
  onOpenShortcuts: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
}) {
  const [exportOpen, setExportOpen] = useState(false);
  const [sliceOpen, setSliceOpen] = useState(false);
  const expRef = useRef<HTMLDivElement>(null);
  const sliceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fn = (e: MouseEvent) => {
      if (expRef.current && !expRef.current.contains(e.target as Node)) setExportOpen(false);
      if (sliceRef.current && !sliceRef.current.contains(e.target as Node)) setSliceOpen(false);
    };
    document.addEventListener("mousedown", fn);
    return () => document.removeEventListener("mousedown", fn);
  }, []);

  const triggerExport = (fmt: string, scope: string) => {
    setExportOpen(false);
    const qs = new URLSearchParams({
      scope,
      slice_mode: sliceMode,
      budget_pct: String(budgetPct),
    });
    window.open(`/api/export/${fmt}?${qs}`, "_blank");
  };

  const stopPct = summary?.slice.stop_summary.recommended_stop_pct ?? 48.7;
  const stopRank = summary?.slice.stop_summary.recommended_stop_rank ?? 0;

  const sliceLabel =
    sliceMode === "top_pct"
      ? `Top ${budgetPct}% (${summary?.slice.frames_in_slice ?? 0})`
      : sliceMode === "auto_stop"
        ? `Auto-Stop ${stopPct}%`
        : sliceMode === "min_risk"
          ? `Risk ≥ ${minRiskScore}`
          : sliceMode === "critical_only"
            ? "CRITICAL Only"
            : "Full Batch (100%)";

  return (
    <header className="h-12 px-3 border-b border-border/80 bg-[#0d1118] text-slate-200 flex items-center justify-between gap-2">
      {/* Left: Dataset + Slice + Auto-Stop */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-white/10 bg-[#141923]">
          <Database className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" strokeWidth={1.75} />
          <select
            value={activeDatasetId}
            onChange={(e) => onSwitchDataset(e.target.value)}
            className="bg-transparent text-xs font-medium text-slate-100 outline-none max-w-[200px] sm:max-w-[280px] truncate cursor-pointer"
          >
            {datasets.map((d) => (
              <option key={d.dataset_id} value={d.dataset_id} className="bg-[#141923] text-slate-100">
                {d.label}
              </option>
            ))}
          </select>
        </div>

        {/* Slice Popover */}
        <div ref={sliceRef} className="relative">
          <button
            type="button"
            onClick={() => setSliceOpen((o) => !o)}
            className="h-8 px-2.5 rounded-lg border border-white/10 bg-[#141923] hover:bg-white/10 text-xs font-medium flex items-center gap-1.5 text-slate-200"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-300" />
            <span className="font-mono tabular-nums">{sliceLabel}</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {sliceOpen && (
            <div className="absolute left-0 top-9 z-40 w-72 rounded-lg border border-white/15 bg-[#141923] text-slate-200 shadow-2xl p-3 text-xs space-y-3">
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Chế độ Review Slice</label>
                <select
                  value={sliceMode}
                  onChange={(e) => onChangeSliceMode(e.target.value as SliceMode)}
                  className="w-full h-8 px-2 rounded border border-white/10 bg-[#0d1118] text-xs outline-none"
                >
                  <option value="top_pct">Custom Top K%</option>
                  <option value="auto_stop">Smart Auto-Stop ({stopPct}%)</option>
                  <option value="min_risk">Risk Score ≥ Threshold</option>
                  <option value="critical_only">CRITICAL Tier Only</option>
                  <option value="all">Full Batch (100%)</option>
                </select>
              </div>

              {sliceMode === "top_pct" && (
                <div className="space-y-1">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-slate-400">Ngân sách review</span>
                    <span>
                      {budgetPct}% ({summary?.slice.frames_in_slice ?? 0} ảnh)
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    step={1}
                    value={budgetPct}
                    onChange={(e) => onChangeBudgetPct(Number(e.target.value))}
                    className="w-full accent-indigo-400 cursor-pointer"
                  />
                </div>
              )}

              {sliceMode === "min_risk" && (
                <div className="space-y-1">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-slate-400">Ngưỡng Risk Score</span>
                    <span>≥ {minRiskScore}</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={95}
                    step={5}
                    value={minRiskScore}
                    onChange={(e) => onChangeMinRiskScore(Number(e.target.value))}
                    className="w-full accent-indigo-400 cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Auto-Stop Quick Pill */}
        <button
          type="button"
          onClick={() => onChangeSliceMode("auto_stop")}
          title="Chuyển sang điểm dừng tối ưu Auto-Stop"
          className={`hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-mono transition ${
            sliceMode === "auto_stop"
              ? "border-indigo-400/50 bg-indigo-500/20 text-indigo-200"
              : "border-white/10 bg-[#141923] text-slate-300 hover:bg-white/10"
          }`}
        >
          <Flag className="w-3.5 h-3.5 text-indigo-300" />
          <span>Auto-Stop · #{stopRank}</span>
        </button>
      </div>

      {/* Right: Export + Filters + Shortcuts + Theme */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleFilters}
          title="Hiện/ẩn thanh bộ lọc"
          className={`h-8 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition ${
            filtersOpen || activeFilterCount > 0
              ? "border-indigo-400/50 bg-indigo-500/20 text-indigo-200"
              : "border-white/10 bg-[#141923] text-slate-300 hover:bg-white/10"
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Filters</span>
          {activeFilterCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-indigo-500 text-white font-mono text-[10px]">
              {activeFilterCount}
            </span>
          )}
        </button>

        {/* Export Menu */}
        <div ref={expRef} className="relative">
          <button
            type="button"
            onClick={() => setExportOpen((o) => !o)}
            className="h-8 px-2.5 rounded-lg border border-white/10 bg-[#141923] hover:bg-white/10 text-xs font-medium flex items-center gap-1.5 text-slate-200"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {exportOpen && (
            <div className="absolute right-0 top-9 z-40 w-64 rounded-lg border border-white/15 bg-[#141923] text-slate-200 shadow-2xl p-1.5 text-xs space-y-1">
              <div className="px-2 py-1 text-[11px] font-medium text-slate-400 border-b border-white/10">
                Full Dataset (đã gồm các sửa đổi)
              </div>
              <button
                type="button"
                onClick={() => triggerExport("bdd100k_json", "all")}
                className="w-full text-left px-2.5 py-1.5 rounded hover:bg-white/10 font-medium"
              >
                BDD100K Cleaned (.json)
              </button>
              <button
                type="button"
                onClick={() => triggerExport("cvat_xml", "all")}
                className="w-full text-left px-2.5 py-1.5 rounded hover:bg-white/10 font-medium"
              >
                CVAT for Images 1.1 (.xml)
              </button>
              <button
                type="button"
                onClick={() => triggerExport("yolo_zip", "all")}
                className="w-full text-left px-2.5 py-1.5 rounded hover:bg-white/10 font-medium"
              >
                YOLO 6-Class Labels (.zip)
              </button>
              <div className="px-2 py-1 text-[11px] font-medium text-slate-400 border-t border-b border-white/10">
                Active Review Slice ({summary?.slice.frames_in_slice ?? 0} frames)
              </div>
              <button
                type="button"
                onClick={() => triggerExport("triage_csv", "slice")}
                className="w-full text-left px-2.5 py-1.5 rounded hover:bg-white/10 font-medium"
              >
                Prioritized Triage Queue (.csv)
              </button>
              <button
                type="button"
                onClick={() => triggerExport("cvat_xml", "slice")}
                className="w-full text-left px-2.5 py-1.5 rounded hover:bg-white/10 font-medium"
              >
                Active Slice CVAT 1.1 (.xml)
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Bảng phím tắt [?]"
          className="w-8 h-8 rounded-lg border border-white/10 bg-[#141923] hover:bg-white/10 flex items-center justify-center text-slate-300"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleDark}
          title="Đổi Sáng / Tối"
          className="lg:hidden w-8 h-8 rounded-lg border border-white/10 bg-[#141923] hover:bg-white/10 flex items-center justify-center text-slate-300"
        >
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </div>
    </header>
  );
}
