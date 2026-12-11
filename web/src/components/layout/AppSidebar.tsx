import {
  BarChart3,
  GitCompare,
  Layers,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Scan,
  Sun,
  Table2,
  UploadCloud,
} from "lucide-react";
import type { WorkspaceSummary } from "../../types/qc";

export type AppView = "editor" | "table" | "analytics" | "diff" | "cvat";

export function AppSidebar({
  activeView,
  onSelectView,
  summary,
  darkMode,
  onToggleDark,
  collapsed,
  onToggleCollapse,
}: {
  activeView: AppView;
  onSelectView: (v: AppView) => void;
  summary: WorkspaceSummary | null;
  darkMode: boolean;
  onToggleDark: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const detectorCount = summary?.detectors_catalog.length ?? 7;

  const navItems: { id: AppView; label: string; icon: typeof Scan; badge?: string | number }[] = [
    {
      id: "editor",
      label: "Triage & Box Editor",
      icon: Scan,
      badge: summary?.slice.frames_in_slice,
    },
    {
      id: "table",
      label: "Queue Data Table",
      icon: Table2,
      badge: summary?.dataset.total_frames,
    },
    {
      id: "analytics",
      label: "Detector & ROI",
      icon: BarChart3,
      badge: detectorCount,
    },
    {
      id: "diff",
      label: "Pre-Label Diff",
      icon: GitCompare,
    },
    {
      id: "cvat",
      label: "CVAT Sync & Upload",
      icon: UploadCloud,
    },
  ];

  return (
    <aside
      className={`flex-shrink-0 border-b lg:border-b-0 lg:border-r border-border/80 bg-[#0d1118] text-slate-200 flex lg:flex-col justify-between transition-all duration-200 ${
        collapsed ? "w-full lg:w-14" : "w-full lg:w-56"
      }`}
    >
      <div className="flex lg:flex-col items-center lg:items-stretch w-full">
        {/* Logo + Collapse Toggle */}
        <div
          className={`h-12 px-2.5 flex items-center border-b border-border/80 ${
            collapsed ? "justify-center" : "justify-between"
          }`}
        >
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"}
            className="flex items-center gap-2.5 min-w-0"
          >
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 flex items-center justify-center flex-shrink-0">
              <Layers className="w-4 h-4" strokeWidth={2} />
            </div>
            {!collapsed && (
              <div className="text-left truncate">
                <div className="font-semibold text-[13px] tracking-tight leading-tight text-white">
                  SpotlightQC
                </div>
                <div className="text-[10px] text-slate-400 leading-tight font-mono">
                  {detectorCount}-Detector QA
                </div>
              </div>
            )}
          </button>

          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Thu gọn sidebar"
              className="hidden lg:flex w-7 h-7 rounded-md hover:bg-white/10 items-center justify-center text-slate-400 hover:text-white"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Items */}
        <nav className="p-2 flex lg:flex-col gap-1.5 overflow-x-auto w-full">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => onSelectView(item.id)}
                className={`flex items-center ${
                  collapsed ? "justify-center px-2 py-2" : "justify-between px-2.5 py-2"
                } rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-indigo-500/25 text-indigo-200 border border-indigo-400/40"
                    : "text-slate-400 hover:text-slate-100 hover:bg-white/5 border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={1.75} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.badge !== undefined && (
                  <span className="px-1.5 py-0.5 rounded bg-black/40 border border-white/10 font-mono text-[10px] tabular-nums text-slate-300">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Controls: Expand + Dark/Light */}
      <div className="hidden lg:flex flex-col gap-1.5 p-2 border-t border-border/80">
        {collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Mở rộng sidebar"
            className="w-full h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onToggleDark}
          title="Đổi giao diện Sáng / Tối"
          className={`w-full h-8 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 flex items-center ${
            collapsed ? "justify-center" : "justify-between px-2.5"
          } text-xs text-slate-300`}
        >
          {!collapsed && <span>{darkMode ? "Dark Mode" : "Light Mode"}</span>}
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </div>
    </aside>
  );
}
