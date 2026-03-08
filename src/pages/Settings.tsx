import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useStore, AppSettings } from "../store";
import { useTheme } from "next-themes";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Switch } from "../components/ui/switch";
import { Separator } from "../components/ui/separator";
import { Badge } from "../components/ui/badge";
import { cn } from "../lib/utils";
import {
  Save, RotateCcw, Server, Chrome, FolderOpen, Palette,
  Sun, Moon, Monitor, Minus, Plus, Info, FileSearch, Check,
  Puzzle, Download, RefreshCw, Loader2, PlayCircle, StopCircle,
  Terminal, AlertCircle,
} from "lucide-react";

// ─── Settings Form Schema ───────────────────────────────────
const settingsSchema = z.object({
  port: z.number().min(1024, "Min 1024").max(65535, "Max 65535"),
  chrome_path: z.string(),
  auto_start: z.boolean(),
  profiles_dir: z.string().min(1, "Required"),
});

type SettingsFormData = z.infer<typeof settingsSchema>;

export default function Settings() {
  const { settings, setSettings, zoomLevel, zoomIn, zoomOut, resetZoom } = useStore();
  const { theme, setTheme } = useTheme();
  const [saved, setSaved] = useState(false);
  const [skillInstalled, setSkillInstalled] = useState(false);
  const [skillInstalling, setSkillInstalling] = useState(false);
  const [skillMessage, setSkillMessage] = useState("");
  const [bgService, setBgService] = useState<{installed:boolean,running:boolean,log_path:string|null}>({installed:false,running:false,log_path:null});
  const [bgLoading, setBgLoading] = useState(false);
  const [bgMessage, setBgMessage] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isDirty },
  } = useForm<SettingsFormData>({
    resolver: zodResolver(settingsSchema),
    defaultValues: settings,
  });

  const autoStart = watch("auto_start");
  const chromePath = watch("chrome_path");
  const profilesDir = watch("profiles_dir");

  useEffect(() => {
    invoke<AppSettings>("get_settings").then((s) => {
      setSettings(s);
      reset(s);
    });
    invoke<boolean>("check_skill_installed").then(setSkillInstalled);
    invoke<any>("check_background_service").then(setBgService);
  }, []);

  const handleInstallBgService = async () => {
    setBgLoading(true); setBgMessage("");
    try {
      const msg = await invoke<string>("install_background_service");
      setBgMessage(msg);
      const s = await invoke<any>("check_background_service");
      setBgService(s);
    } catch (e: any) { setBgMessage(String(e)); }
    finally { setBgLoading(false); }
  };

  const handleUninstallBgService = async () => {
    setBgLoading(true); setBgMessage("");
    try {
      const msg = await invoke<string>("uninstall_background_service");
      setBgMessage(msg);
      setBgService({installed:false,running:false,log_path:null});
    } catch (e: any) { setBgMessage(String(e)); }
    finally { setBgLoading(false); }
  };

  const onSubmit = async (data: SettingsFormData) => {
    try {
      const s = await invoke<AppSettings>("save_settings", {
        port: data.port,
        chromePath: data.chrome_path,
        autoStart: data.auto_start,
        profilesDirPath: data.profiles_dir,
      });
      setSettings(s);
      reset(s);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e: any) {
      alert(String(e));
    }
  };

  const pickChromePath = async () => {
    const selected = await open({
      multiple: false,
      directory: false,
      title: "Select Chrome/Brave executable",
    });
    if (selected) {
      setValue("chrome_path", selected as string, { shouldDirty: true });
    }
  };

  const pickProfilesDir = async () => {
    const selected = await open({
      multiple: false,
      directory: true,
      title: "Select profiles directory",
    });
    if (selected) {
      setValue("profiles_dir", selected as string, { shouldDirty: true });
    }
  };

  const handleInstallSkill = async () => {
    setSkillInstalling(true);
    setSkillMessage("");
    try {
      await invoke<string>("install_skill_to_openclaw");
      setSkillInstalled(true);
      setSkillMessage("Skill installed! Restart OpenClaw to activate.");
    } catch (e: any) {
      setSkillMessage(String(e));
    } finally {
      setSkillInstalling(false);
    }
  };

  const themeOptions = [
    { value: "light", icon: Sun, label: "Light" },
    { value: "dark", icon: Moon, label: "Dark" },
    { value: "system", icon: Monitor, label: "System" },
  ] as const;

  return (
    <div className="flex-1 overflow-y-auto">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/80 backdrop-blur-lg border-b border-border px-6 py-4" data-tauri-drag-region>
        <div className="flex items-center justify-between max-w-2xl">
          <div>
            <h1 className="text-xl font-bold tracking-tight" style={{ fontFamily: 'var(--font-heading)' }}>Settings</h1>
            <p className="text-muted-foreground text-xs mt-0.5">Configure your GinBrowser preferences</p>
          </div>
          <div className="flex items-center gap-2">
            {isDirty && (
              <Button type="button" variant="ghost" size="sm" onClick={() => reset(settings)} className="gap-1.5 h-8 text-xs">
                <RotateCcw size={12} /> Discard
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              disabled={!isDirty}
              onClick={handleSubmit(onSubmit)}
              className={cn("gap-1.5 h-8 text-xs", saved && "bg-emerald-600 hover:bg-emerald-600")}
            >
              {saved ? <><Check size={12} /> Saved</> : <><Save size={12} /> Save Changes</>}
            </Button>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="max-w-2xl px-6 py-6 flex flex-col gap-8">
        {/* ──── API Server ──── */}
        <section>
          <SectionHeader icon={Server} title="API Server" description="HTTP API server for browser automation" />
          <div className="mt-4 space-y-4">
            {/* Port */}
            <SettingRow label="Port" description="HTTP API server port (1024-65535)">
              <div className="flex flex-col items-end gap-1">
                <Input
                  id="port"
                  type="number"
                  className="w-28 h-9 text-sm font-mono"
                  {...register("port", { valueAsNumber: true })}
                />
                {errors.port && <p className="text-[11px] text-destructive">{errors.port.message}</p>}
              </div>
            </SettingRow>

            <Separator />

            {/* Auto-start */}
            <SettingRow label="Auto-start server" description="Launch API server when app starts">
              <Switch
                id="auto-start"
                checked={autoStart}
                onCheckedChange={(checked) => setValue("auto_start", checked, { shouldDirty: true })}
              />
            </SettingRow>
          </div>
        </section>

        {/* ──── Browser ──── */}
        <section>
          <SectionHeader icon={Chrome} title="Browser" description="Chrome or Brave binary for stealth sessions" />
          <div className="mt-4 space-y-3">
            <Label htmlFor="chrome-path" className="text-xs text-muted-foreground">Chrome/Brave Executable Path</Label>
            <div className="flex gap-2">
              <Input
                id="chrome-path"
                placeholder="Auto-detect"
                className="font-mono text-xs h-9 flex-1"
                {...register("chrome_path")}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 gap-1.5 shrink-0 cursor-pointer"
                onClick={pickChromePath}
              >
                <FileSearch size={14} />
                Browse
              </Button>
            </div>
            {chromePath ? (
              <p className="text-[11px] text-muted-foreground/60 font-mono truncate">{chromePath}</p>
            ) : (
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground/60">
                <Info size={10} />
                <span>Leave empty to auto-detect Chrome or Brave</span>
              </div>
            )}
          </div>
        </section>

        {/* ──── Storage ──── */}
        <section>
          <SectionHeader icon={FolderOpen} title="Storage" description="Where browser profile data is stored" />
          <div className="mt-4 space-y-3">
            <Label htmlFor="profiles-dir" className="text-xs text-muted-foreground">Profiles Directory</Label>
            <div className="flex gap-2">
              <Input
                id="profiles-dir"
                className="font-mono text-xs h-9 flex-1"
                {...register("profiles_dir")}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 gap-1.5 shrink-0 cursor-pointer"
                onClick={pickProfilesDir}
              >
                <FolderOpen size={14} />
                Browse
              </Button>
            </div>
            {errors.profiles_dir && <p className="text-[11px] text-destructive">{errors.profiles_dir.message}</p>}
            {profilesDir && (
              <p className="text-[11px] text-muted-foreground/60 font-mono truncate">{profilesDir}</p>
            )}
          </div>
        </section>

        {/* ──── Appearance ──── */}
        <section>
          <SectionHeader icon={Palette} title="Appearance" description="Theme, zoom, and visual preferences" />
          <div className="mt-4 space-y-5">
            {/* Theme */}
            <SettingRow label="Theme" description="Color scheme for the interface">
              <div className="flex items-center gap-1 rounded-xl bg-muted p-1">
                {themeOptions.map(({ value, icon: Icon, label }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setTheme(value)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 cursor-pointer border-none",
                      theme === value
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground bg-transparent"
                    )}
                  >
                    <Icon size={13} />
                    {label}
                  </button>
                ))}
              </div>
            </SettingRow>

            <Separator />

            {/* Zoom */}
            <SettingRow
              label="Interface Zoom"
              description={
                <span>
                  {Math.round(zoomLevel * 100)}%
                  <span className="text-muted-foreground/40 ml-1.5">
                    Cmd+/- to adjust
                  </span>
                </span>
              }
            >
              <div className="flex items-center gap-1">
                <Button type="button" variant="outline" size="icon" className="h-8 w-8 cursor-pointer" onClick={zoomOut}>
                  <Minus size={14} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs font-mono min-w-[48px] cursor-pointer"
                  onClick={resetZoom}
                >
                  {Math.round(zoomLevel * 100)}%
                </Button>
                <Button type="button" variant="outline" size="icon" className="h-8 w-8 cursor-pointer" onClick={zoomIn}>
                  <Plus size={14} />
                </Button>
              </div>
            </SettingRow>
          </div>
        </section>

        {/* ──── Background Service ──── */}
        <section>
          <SectionHeader icon={Terminal} title="Background Service" description="Run API server as a system service, auto-start on login" />
          <div className="mt-4 space-y-3">
            {/* Status card */}
            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Label className="text-sm">System Service</Label>
                    {bgService.installed ? (
                      <Badge variant="outline" className={cn("text-[10px] px-1.5 py-0",
                        bgService.running
                          ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                          : "bg-amber-500/10 text-amber-600 border-amber-500/20"
                      )}>
                        {bgService.running ? "● Running" : "○ Stopped"}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground">
                        Not installed
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {bgService.installed
                      ? "API server runs in background and restarts automatically"
                      : "Install to auto-start API server on Mac login, even without opening the app"}
                  </p>
                  {bgMessage && (
                    <p className={cn("text-[11px] mt-1.5 font-medium flex items-center gap-1",
                      bgMessage.toLowerCase().includes("error") || bgMessage.toLowerCase().includes("fail")
                        ? "text-destructive" : "text-emerald-600"
                    )}>
                      {bgMessage}
                    </p>
                  )}
                </div>
                <div className="flex gap-2 shrink-0">
                  {bgService.installed ? (
                    <Button type="button" variant="outline" size="sm"
                      className="h-9 gap-1.5 text-destructive hover:text-destructive cursor-pointer"
                      disabled={bgLoading} onClick={handleUninstallBgService}>
                      {bgLoading ? <Loader2 size={14} className="animate-spin" /> : <StopCircle size={14} />}
                      Uninstall
                    </Button>
                  ) : (
                    <Button type="button" variant="default" size="sm"
                      className="h-9 gap-1.5 cursor-pointer"
                      disabled={bgLoading} onClick={handleInstallBgService}>
                      {bgLoading ? <Loader2 size={14} className="animate-spin" /> : <PlayCircle size={14} />}
                      Install Service
                    </Button>
                  )}
                </div>
              </div>

              {/* Info rows */}
              <div className="border-t border-border pt-3 space-y-1.5">
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <AlertCircle size={11} className="shrink-0" />
                  <span>Runs via macOS launchd — survives app quit and system restart</span>
                </div>
                {bgService.log_path && (
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-mono">
                    <Terminal size={11} className="shrink-0" />
                    <span className="truncate">{bgService.log_path}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ──── OpenClaw Integration ──── */}
        <section>
          <SectionHeader icon={Puzzle} title="OpenClaw Skill" description="AI assistant integration for browser automation" />
          <div className="mt-4">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/30 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Label className="text-sm">Stealth Browser Skill</Label>
                  {skillInstalled ? (
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                      <Check size={10} className="mr-0.5" /> Installed
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground">
                      Not installed
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Install the skill so your AI assistant can control this browser automatically
                </p>
                {skillMessage && (
                  <p className={cn(
                    "text-[11px] mt-1.5 font-medium",
                    skillInstalled ? "text-emerald-600" : "text-destructive"
                  )}>
                    {skillMessage}
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant={skillInstalled ? "outline" : "default"}
                size="sm"
                className="h-9 gap-1.5 shrink-0 cursor-pointer"
                disabled={skillInstalling}
                onClick={handleInstallSkill}
              >
                {skillInstalling ? (
                  <><Loader2 size={14} className="animate-spin" /> Installing...</>
                ) : skillInstalled ? (
                  <><RefreshCw size={14} /> Reinstall</>
                ) : (
                  <><Download size={14} /> Install Skill</>
                )}
              </Button>
            </div>
          </div>
        </section>

        {/* ──── About ──── */}
        <section className="pb-4">
          <div className="flex items-center gap-3 rounded-xl bg-muted/50 border border-border p-4">
            <img
              src="/images/logo-sm.png"
              alt="GinBrowser"
              className="w-10 h-10 rounded-lg object-contain"
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
            />
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>GinBrowser</span>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-mono">v0.1.0</Badge>
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">Antidetect browser manager for stealth browsing</p>
            </div>
          </div>
        </section>
      </form>
    </div>
  );
}

// ─── Reusable layout components ─────────────────────────────

function SectionHeader({ icon: Icon, title, description }: {
  icon: typeof Server;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
        <Icon size={15} className="text-primary" />
      </div>
      <div>
        <h2 className="text-sm font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>{title}</h2>
        <p className="text-[11px] text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

function SettingRow({ label, description, children }: {
  label: string;
  description: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <Label className="text-sm">{label}</Label>
        <p className="text-[11px] text-muted-foreground mt-0.5">{description}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
