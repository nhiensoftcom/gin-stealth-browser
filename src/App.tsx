import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useStore } from "./store";
import { ThemeProvider } from "./components/ThemeProvider";
import { TooltipProvider } from "./components/ui/tooltip";
import Sidebar from "./components/Sidebar";
import Dashboard from "./pages/Dashboard";
import Profiles from "./pages/Profiles";
import ApiDocs from "./pages/ApiDocs";
import Settings from "./pages/Settings";
import Setup from "./pages/Setup";
import "./index.css";

function ZoomWrapper({ children }: { children: React.ReactNode }) {
  const { zoomLevel, zoomIn, zoomOut, resetZoom } = useStore();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMeta = e.metaKey || e.ctrlKey;
      if (!isMeta) return;

      if (e.key === "=" || e.key === "+") {
        e.preventDefault();
        zoomIn();
      } else if (e.key === "-") {
        e.preventDefault();
        zoomOut();
      } else if (e.key === "0") {
        e.preventDefault();
        resetZoom();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [zoomIn, zoomOut, resetZoom]);

  return (
    <div
      style={{
        zoom: zoomLevel,
        width: `${100 / zoomLevel}%`,
        height: `${100 / zoomLevel}%`,
      }}
    >
      {children}
    </div>
  );
}

function AppContent() {
  const { page } = useStore();
  const [setupDone, setSetupDone] = useState<boolean | null>(null);

  useEffect(() => {
    const passed = localStorage.getItem("setup-passed");
    if (passed === "1") {
      setSetupDone(true);
      return;
    }
    invoke<{ all_ok: boolean }>("check_dependencies")
      .then((res) => {
        if (res.all_ok) {
          localStorage.setItem("setup-passed", "1");
          setSetupDone(true);
        } else {
          setSetupDone(false);
        }
      })
      .catch(() => setSetupDone(false));
  }, []);

  if (setupDone === null) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!setupDone) {
    return (
      <Setup
        onComplete={() => {
          localStorage.setItem("setup-passed", "1");
          setSetupDone(true);
        }}
      />
    );
  }

  const renderPage = () => {
    switch (page) {
      case "dashboard": return <Dashboard />;
      case "profiles": return <Profiles />;
      case "api-docs": return <ApiDocs />;
      case "settings": return <Settings />;
    }
  };

  return (
    <div className="flex h-screen bg-background text-foreground">
      <Sidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {renderPage()}
      </main>
    </div>
  );
}

function App() {
  return (
    <ThemeProvider defaultTheme="dark" storageKey="gin-theme" attribute="class">
      <TooltipProvider>
        <ZoomWrapper>
          <AppContent />
        </ZoomWrapper>
      </TooltipProvider>
    </ThemeProvider>
  );
}

export default App;
