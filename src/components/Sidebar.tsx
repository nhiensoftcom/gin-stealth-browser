import { useStore, Page } from "../store";
import { ThemeToggle } from "./ThemeToggle";
import { cn } from "../lib/utils";
import {
  LayoutDashboard,
  Users,
  BookOpen,
  Settings,
  Fingerprint,
} from "lucide-react";

const navItems: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "profiles", label: "Profiles", icon: Users },
  { id: "api-docs", label: "API Docs", icon: BookOpen },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function Sidebar() {
  const { page, setPage, apiStatus } = useStore();

  return (
    <div className="w-[220px] h-full flex flex-col border-r border-sidebar-border bg-sidebar shrink-0">
      {/* Header with drag region */}
      <div
        className="flex items-center justify-between px-4 py-4 border-b border-sidebar-border"
        data-tauri-drag-region
      >
        <div className="flex items-center gap-2.5" data-tauri-drag-region>
          <img
            src="/images/logo-sm.png"
            alt="GinBrowser"
            className="w-8 h-8 rounded-lg object-contain"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
              (e.target as HTMLImageElement).nextElementSibling?.classList.remove('hidden');
            }}
          />
          <div className="w-8 h-8 rounded-xl bg-primary/10 items-center justify-center glow-emerald-sm hidden">
            <Fingerprint size={16} className="text-primary" />
          </div>
        </div>
        <ThemeToggle />
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-3 px-3 flex flex-col gap-0.5">
        {navItems.map((item) => {
          const active = page === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setPage(item.id)}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-200 cursor-pointer border-none w-full text-left",
                active
                  ? "bg-primary/10 text-primary shadow-sm"
                  : "bg-transparent text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
              )}
            >
              <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Footer - Status + Version */}
      <div className="px-4 py-3 border-t border-sidebar-border">
        <div className="flex items-center gap-2.5 text-xs">
          <div
            className={cn(
              "w-2 h-2 rounded-full shrink-0",
              apiStatus.running ? "bg-primary pulse-dot" : "bg-destructive"
            )}
          />
          <span className="text-muted-foreground">
            API {apiStatus.running ? "Running" : "Stopped"}
          </span>
          {apiStatus.running && (
            <span className="text-muted-foreground/50 ml-auto font-mono text-[11px]">
              :{apiStatus.port}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 mt-2 text-[10px] text-muted-foreground/40">
          <Fingerprint size={10} />
          <span>v0.1.0</span>
        </div>
      </div>
    </div>
  );
}
