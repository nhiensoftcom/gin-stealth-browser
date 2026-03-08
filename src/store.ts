import { create } from "zustand";

export interface WarmStatus {
  last_warmed?: string;
  pages_visited: number;
  intensity: string;
  elapsed_seconds: number;
}

export interface Profile {
  id: string;
  name: string;
  proxy?: string;
  notes: string;
  created_at: string;
  warm_status?: WarmStatus;
}

export interface ApiStatus {
  running: boolean;
  port: number;
  pid?: number;
}

export interface AppSettings {
  port: number;
  chrome_path: string;
  auto_start: boolean;
  profiles_dir: string;
}

export type Page = "dashboard" | "profiles" | "api-docs" | "settings";

interface Store {
  page: Page;
  profiles: Profile[];
  apiStatus: ApiStatus;
  settings: AppSettings;
  zoomLevel: number;

  setPage: (p: Page) => void;
  setProfiles: (p: Profile[]) => void;
  setApiStatus: (s: ApiStatus) => void;
  setSettings: (s: AppSettings) => void;
  setZoomLevel: (z: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
}

const ZOOM_STEP = 0.1;
const ZOOM_MIN = 0.6;
const ZOOM_MAX = 1.5;

function clampZoom(z: number): number {
  return Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 100) / 100;
}

// Restore from localStorage
const savedZoom = typeof window !== "undefined"
  ? parseFloat(localStorage.getItem("gin-zoom") || "1") || 1
  : 1;

export const useStore = create<Store>((set, get) => ({
  page: "dashboard",
  profiles: [],
  apiStatus: { running: false, port: 3721 },
  settings: {
    port: 3721,
    chrome_path: "",
    auto_start: false,
    profiles_dir: "~/.stealth-profiles",
  },
  zoomLevel: clampZoom(savedZoom),

  setPage: (page) => set({ page }),
  setProfiles: (profiles) => set({ profiles }),
  setApiStatus: (apiStatus) => set({ apiStatus }),
  setSettings: (settings) => set({ settings }),
  setZoomLevel: (z) => {
    const clamped = clampZoom(z);
    localStorage.setItem("gin-zoom", String(clamped));
    set({ zoomLevel: clamped });
  },
  zoomIn: () => {
    const z = clampZoom(get().zoomLevel + ZOOM_STEP);
    localStorage.setItem("gin-zoom", String(z));
    set({ zoomLevel: z });
  },
  zoomOut: () => {
    const z = clampZoom(get().zoomLevel - ZOOM_STEP);
    localStorage.setItem("gin-zoom", String(z));
    set({ zoomLevel: z });
  },
  resetZoom: () => {
    localStorage.setItem("gin-zoom", "1");
    set({ zoomLevel: 1 });
  },
}));
