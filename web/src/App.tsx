import { useCallback, useEffect, useState } from "react";
import { RotateCcw, Search, X } from "lucide-react";
import { qcApi } from "./api/client";
import { AppSidebar, type AppView } from "./components/layout/AppSidebar";
import { TopHeaderBar } from "./components/layout/TopHeaderBar";
import { FacetedDetectorPopover, ZincButton } from "./components/ui/Primitives";
import { CvatSyncUploadPage } from "./pages/CvatSyncUploadPage";
import { DetectorAnalyticsPage } from "./pages/DetectorAnalyticsPage";
import { PrelabelDiffPage } from "./pages/PrelabelDiffPage";
import { QueueDataTablePage } from "./pages/QueueDataTablePage";
import { TriageWorkstationPage } from "./pages/TriageWorkstationPage";
import type {
  DatasetInfo,
  PaginatedFramesResponse,
  SliceMode,
  WorkspaceSummary,
} from "./types/qc";

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [activeView, setActiveView] = useState<AppView>("editor");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const [datasets, setDatasets] = useState<DatasetInfo[]>([]);
  const [activeDatasetId, setActiveDatasetId] = useState("");
  const [summary, setSummary] = useState<WorkspaceSummary | null>(null);
  const [framesPage, setFramesPage] = useState<PaginatedFramesResponse | null>(null);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);

  // Flexible review budget & faceted filter state
  const [sliceMode, setSliceMode] = useState<SliceMode>("top_pct");
  const [budgetPct, setBudgetPct] = useState<number>(20);
  const [minRiskScore, setMinRiskScore] = useState<number>(50);
  const [selectedDetectors, setSelectedDetectors] = useState<string[]>([]);
  const [domainFilter, setDomainFilter] = useState<string>("");
  const [tierFilter, setTierFilter] = useState<string>("");
  const [annotatorFilter, setAnnotatorFilter] = useState<string>("");
  const [onlyEdited, setOnlyEdited] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [page, setPage] = useState<number>(1);

  const [toastNote, setToastNote] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [filterAppliedTick, setFilterAppliedTick] = useState(0);

  const showToast = (msg: string) => {
    setToastNote(msg);
  };

  useEffect(() => {
    if (!toastNote) return;
    const t = window.setTimeout(() => setToastNote(null), 3500);
    return () => window.clearTimeout(t);
  }, [toastNote]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.key === "?") setShortcutsOpen((v) => !v);
      else if (e.key === "Escape" && shortcutsOpen) setShortcutsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcutsOpen]);

  const loadDatasets = useCallback(async () => {
    const res = await qcApi.listDatasets();
    setDatasets(res.datasets);
    setActiveDatasetId(res.active_dataset_id);
  }, []);

  useEffect(() => {
    loadDatasets();
  }, [loadDatasets]);

  useEffect(() => {
    let cancelled = false;
    qcApi
      .getSummary({ slice_mode: sliceMode, budget_pct: budgetPct, min_risk_score: minRiskScore })
      .then((s) => {
        if (!cancelled) setSummary(s);
      })
      .catch((err) => console.error("Summary load error:", err));
    return () => {
      cancelled = true;
    };
  }, [activeDatasetId, sliceMode, budgetPct, minRiskScore, refreshTick]);

  useEffect(() => {
    let cancelled = false;
    qcApi
      .listFrames({
        slice_mode: sliceMode,
        budget_pct: budgetPct,
        min_risk_score: minRiskScore,
        detectors: selectedDetectors,
        domain: domainFilter,
        tier: tierFilter,
        annotator: annotatorFilter,
        only_edited: onlyEdited,
        search: searchQuery,
        page,
        page_size: 40,
      })
      .then((fp) => {
        if (cancelled) return;
        setFramesPage(fp);
        setSelectedImageId((prev) => prev ?? fp.items[0]?.image_id ?? null);
      })
      .catch((err) => console.error("Frames load error:", err));
    return () => {
      cancelled = true;
    };
  }, [
    activeDatasetId,
    sliceMode,
    budgetPct,
    minRiskScore,
    selectedDetectors,
    domainFilter,
    tierFilter,
    annotatorFilter,
    onlyEdited,
    searchQuery,
    page,
    refreshTick,
  ]);

  const handleSwitchDataset = async (datasetId: string) => {
    const res = await qcApi.switchDataset(datasetId);
    setActiveDatasetId(res.active_dataset_id);
    setSelectedImageId(null);
    setAnnotatorFilter("");
    setPage(1);
    await loadDatasets();
    showToast(`Đã chuyển sang ${res.label} (${res.total_frames} ảnh)`);
  };

  const activeFilterCount =
    selectedDetectors.length +
    (domainFilter ? 1 : 0) +
    (tierFilter ? 1 : 0) +
    (annotatorFilter ? 1 : 0) +
    (onlyEdited ? 1 : 0) +
    (searchQuery ? 1 : 0);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#0b0e14] text-slate-100">
      <AppSidebar
        activeView={activeView}
        onSelectView={setActiveView}
        summary={summary}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopHeaderBar
          datasets={datasets}
          activeDatasetId={activeDatasetId}
          onSwitchDataset={handleSwitchDataset}
          sliceMode={sliceMode}
          onChangeSliceMode={(m) => {
            setSliceMode(m);
            setPage(1);
          }}
          budgetPct={budgetPct}
          onChangeBudgetPct={(p) => {
            setBudgetPct(p);
            setPage(1);
          }}
          minRiskScore={minRiskScore}
          onChangeMinRiskScore={(s) => {
            setMinRiskScore(s);
            setPage(1);
          }}
          summary={summary}
          activeFilterCount={activeFilterCount}
          filtersOpen={filtersOpen}
          onToggleFilters={() => setFiltersOpen((o) => !o)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
        />

        {/* Collapsible Faceted Filter Bar (hidden by default to maximize canvas space) */}
        {filtersOpen && (activeView === "editor" || activeView === "table") && (
          <section className="px-3 py-2 border-b border-white/10 bg-[#10141d] flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Tìm frame ID, class, weather..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSelectedImageId(null);
                  setFilterAppliedTick((t) => t + 1);
                  setPage(1);
                }}
                className="h-8 pl-8 pr-3 w-52 rounded-md border border-white/10 bg-[#0d1118] text-xs outline-none focus:border-indigo-400"
              />
            </div>

            <FacetedDetectorPopover
              auditRows={summary?.detector_audit ?? []}
              selected={selectedDetectors}
              onChange={(codes) => {
                setSelectedDetectors(codes);
                setSelectedImageId(null);
                setFilterAppliedTick((t) => t + 1);
                setPage(1);
              }}
            />

            <select
              value={domainFilter}
              onChange={(e) => {
                setDomainFilter(e.target.value);
                setSelectedImageId(null);
                setFilterAppliedTick((t) => t + 1);
                setPage(1);
              }}
              className="h-8 px-2.5 rounded-md border border-white/10 bg-[#0d1118] text-xs cursor-pointer"
            >
              <option value="">All Domains (4)</option>
              <option value="daytime_clear">daytime_clear</option>
              <option value="dawn_dusk">dawn_dusk</option>
              <option value="night_clear">night_clear</option>
              <option value="adverse_weather">adverse_weather</option>
            </select>

            <select
              value={tierFilter}
              onChange={(e) => {
                setTierFilter(e.target.value);
                setSelectedImageId(null);
                setFilterAppliedTick((t) => t + 1);
                setPage(1);
              }}
              className="h-8 px-2.5 rounded-md border border-white/10 bg-[#0d1118] text-xs cursor-pointer"
            >
              <option value="">All Tiers</option>
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="LOW">LOW / CLEAN</option>
            </select>

            {summary && summary.dataset.annotators.length > 1 && (
              <select
                value={annotatorFilter}
                onChange={(e) => {
                  setAnnotatorFilter(e.target.value);
                  setSelectedImageId(null);
                  setFilterAppliedTick((t) => t + 1);
                  setPage(1);
                }}
                className="h-8 px-2.5 rounded-md border border-white/10 bg-[#0d1118] text-xs cursor-pointer font-mono"
              >
                <option value="">All Members ({summary.dataset.annotators.length})</option>
                {summary.dataset.annotators.map((ann) => (
                  <option key={ann} value={ann}>
                    Member: {ann}
                  </option>
                ))}
              </select>
            )}

            <label className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md border border-white/10 bg-[#0d1118] text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyEdited}
                onChange={(e) => {
                  setOnlyEdited(e.target.checked);
                  setSelectedImageId(null);
                  setFilterAppliedTick((t) => t + 1);
                  setPage(1);
                }}
                className="accent-indigo-400"
              />
              <span>Edited Only</span>
            </label>

            {activeFilterCount > 0 && (
              <ZincButton
                variant="ghost"
                onClick={() => {
                  setSelectedDetectors([]);
                  setDomainFilter("");
                  setTierFilter("");
                  setAnnotatorFilter("");
                  setOnlyEdited(false);
                  setSearchQuery("");
                  setSelectedImageId(null);
                  setPage(1);
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </ZincButton>
            )}
          </section>
        )}

        {/* Active Page Body */}
        <main className="flex-1 p-3 min-w-0">
          {activeView === "editor" && (
            <TriageWorkstationPage
              framesPage={framesPage}
              selectedImageId={selectedImageId}
              onSelectImageId={setSelectedImageId}
              onPageChange={(nextPage) => {
                setSelectedImageId(null);
                setPage(nextPage);
              }}
              availableClasses={summary?.dataset.classes ?? ["car", "pedestrian", "traffic sign", "traffic light", "truck", "bus"]}
              budgetPct={summary?.slice.effective_budget_pct ?? budgetPct}
              filterAppliedTick={filterAppliedTick}
              onFrameMutated={(note) => {
                showToast(note);
                setRefreshTick((t) => t + 1);
              }}
            />
          )}

          {activeView === "table" && (
            <QueueDataTablePage
              framesPage={framesPage}
              onPageChange={setPage}
              onOpenInEditor={(id) => {
                setSelectedImageId(id);
                setActiveView("editor");
              }}
            />
          )}

          {activeView === "analytics" && (
            <DetectorAnalyticsPage
              summary={summary}
              onSelectDetectorFilter={(code) => {
                setSelectedDetectors([code]);
                setPage(1);
                setActiveView("editor");
              }}
              onSelectBudgetPct={(pct) => {
                setSliceMode("top_pct");
                setBudgetPct(pct);
                setPage(1);
              }}
            />
          )}

          {activeView === "diff" && (
            <PrelabelDiffPage
              datasetId={activeDatasetId}
              onOpenInEditor={(id) => {
                setSelectedImageId(id);
                setActiveView("editor");
              }}
            />
          )}

          {activeView === "cvat" && (
            <CvatSyncUploadPage
              budgetPct={summary?.slice.effective_budget_pct ?? budgetPct}
              onDatasetIngested={async (did, note) => {
                await loadDatasets();
                setActiveDatasetId(did);
                setSelectedImageId(null);
                showToast(note);
                setRefreshTick((t) => t + 1);
                setActiveView("editor");
              }}
            />
          )}
        </main>
      </div>

      {/* Toast Notification */}
      {toastNote && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-lg border border-indigo-400/40 bg-[#141923]/95 text-xs text-slate-100 shadow-2xl font-mono">
          {toastNote}
        </div>
      )}

      {/* Shortcuts Modal */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-white/15 bg-[#141923] p-4 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-semibold text-sm text-white">Phím tắt thao tác nhanh</span>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-slate-300">
              <div className="flex justify-between"><span>Ảnh tiếp theo</span><kbd className="px-1.5 py-0.5 rounded bg-black/50 font-mono">J / →</kbd></div>
              <div className="flex justify-between"><span>Ảnh trước</span><kbd className="px-1.5 py-0.5 rounded bg-black/50 font-mono">K / ←</kbd></div>
              <div className="flex justify-between"><span>Đóng/mở Hàng đợi</span><kbd className="px-1.5 py-0.5 rounded bg-black/50 font-mono">Q / [</kbd></div>
              <div className="flex justify-between"><span>Đóng/mở Panel lỗi</span><kbd className="px-1.5 py-0.5 rounded bg-black/50 font-mono">]</kbd></div>
              <div className="flex justify-between"><span>Vẽ box mới</span><kbd className="px-1.5 py-0.5 rounded bg-black/50 font-mono">N</kbd></div>
              <div className="flex justify-between"><span>Hiện dự đoán model</span><kbd className="px-1.5 py-0.5 rounded bg-black/50 font-mono">M</kbd></div>
              <div className="flex justify-between"><span>Xoá box đang chọn</span><kbd className="px-1.5 py-0.5 rounded bg-black/50 font-mono">Del</kbd></div>
              <div className="flex justify-between"><span>Hoàn tác</span><kbd className="px-1.5 py-0.5 rounded bg-black/50 font-mono">Ctrl+Z</kbd></div>
              <div className="flex justify-between"><span>Lưu & Chấm lại</span><kbd className="px-1.5 py-0.5 rounded bg-black/50 font-mono">Ctrl+S</kbd></div>
              <div className="flex justify-between"><span>Đóng phóng to / Bỏ chọn</span><kbd className="px-1.5 py-0.5 rounded bg-black/50 font-mono">Esc</kbd></div>
              <div className="flex justify-between"><span>Chuyển ô soi 1/2/3</span><kbd className="px-1.5 py-0.5 rounded bg-black/50 font-mono">1 / 2 / 3</kbd></div>
              <div className="flex justify-between"><span>Mở bảng phím tắt</span><kbd className="px-1.5 py-0.5 rounded bg-black/50 font-mono">?</kbd></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
