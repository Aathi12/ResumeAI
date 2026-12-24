import { NavLink, Link } from "react-router-dom";
import {
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileSearch,
  FileText,
  History,
  LayoutDashboard,
  Settings,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";

export interface SidebarNavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
}

export const DASHBOARD_NAV_ITEMS: SidebarNavItem[] = [
  { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
  { label: "Resume Analyzer", to: "/analyzer", icon: Sparkles },
  { label: "AI Resume Generator", to: "/generator", icon: Wand2 },
  { label: "My Resumes", to: "/resumes", icon: FileText },
  { label: "Job Descriptions", to: "/jobs", icon: Briefcase },
  { label: "Analysis History", to: "/history", icon: History },
  { label: "Career Recommendations", to: "/recommendations", icon: Compass },
  { label: "Settings", to: "/settings", icon: Settings },
];

export interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const renderNavLinks = (isCollapsed: boolean) => (
    <nav aria-label="Dashboard navigation" className="flex-1 space-y-1 px-3 py-4">
      {DASHBOARD_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onCloseMobile}
            title={isCollapsed ? item.label : undefined}
            className={({ isActive }) =>
              [
                "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150",
                isCollapsed ? "justify-center px-2" : "",
                isActive
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900",
              ]
                .filter(Boolean)
                .join(" ")
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? "text-indigo-600"
                      : "text-slate-400 group-hover:text-slate-600"
                  }`}
                />
                {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden border-r border-slate-200 bg-white transition-all duration-200 lg:flex lg:flex-col ${
          collapsed ? "w-[72px]" : "w-64"
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-slate-200 px-4 ${
            collapsed ? "justify-center" : "justify-between"
          }`}
        >
          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 text-slate-900 focus:outline-none"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-2xs">
              <FileSearch className="h-4 w-4" />
            </div>
            {!collapsed ? (
              <span className="text-base font-bold tracking-tight text-slate-900">
                ResumeAI
              </span>
            ) : null}
          </Link>
          {!collapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {renderNavLinks(collapsed)}

        {collapsed ? (
          <div className="border-t border-slate-200 p-3 flex justify-center">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="border-t border-slate-100 p-4">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
              <p className="text-xs font-semibold text-slate-800">ResumeAI Workspace</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                Transparent skill &amp; TF-IDF job match workspace.
              </p>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
              <Link
                to="/dashboard"
                onClick={onCloseMobile}
                className="flex items-center gap-2.5 text-slate-900"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                  <FileSearch className="h-4 w-4" />
                </div>
                <span className="text-base font-bold tracking-tight">ResumeAI</span>
              </Link>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(false)}
          </aside>
        </div>
      ) : null}
    </>
  );
}
