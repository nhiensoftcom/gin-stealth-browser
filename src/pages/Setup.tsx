import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  CheckCircle2,
  XCircle,
  Loader2,
  Terminal,
  Chrome,
  Package,
  RefreshCw,
} from "lucide-react";
import { cn } from "../lib/utils";

interface DependencyStatus {
  node: boolean;
  node_version: string;
  chrome: boolean;
  chrome_path: string;
  npm_packages: boolean;
  all_ok: boolean;
}

interface SetupProps {
  onComplete: () => void;
}

type StepStatus = "checking" | "ok" | "missing" | "installing" | "error";

interface Step {
  key: keyof Omit<DependencyStatus, "all_ok" | "node_version" | "chrome_path">;
  label: string;
  description: string;
  icon: React.ReactNode;
  fixable: boolean;
  fixLabel?: string;
  helpText?: string;
}

const steps: Step[] = [
  {
    key: "node",
    label: "Node.js",
    description: "JavaScript runtime để chạy API server",
    icon: <Terminal className="h-5 w-5" />,
    fixable: false,
    helpText: "Cài tại https://nodejs.org (>= v18)",
  },
  {
    key: "chrome",
    label: "Google Chrome / Brave",
    description: "Trình duyệt để crawl web ẩn danh",
    icon: <Chrome className="h-5 w-5" />,
    fixable: false,
    helpText: "Cài Google Chrome hoặc Brave Browser",
  },
  {
    key: "npm_packages",
    label: "npm Packages",
    description: "playwright, turndown, readability...",
    icon: <Package className="h-5 w-5" />,
    fixable: true,
    fixLabel: "Install",
  },
];

export default function Setup({ onComplete }: SetupProps) {
  const [status, setStatus] = useState<DependencyStatus | null>(null);
  const [checking, setChecking] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [installLog, setInstallLog] = useState("");
  const [error, setError] = useState("");

  const check = async () => {
    setChecking(true);
    setError("");
    try {
      const result = await invoke<DependencyStatus>("check_dependencies");
      setStatus(result);
    } catch (e) {
      setError(String(e));
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    check();
  }, []);

  const installPackages = async () => {
    setInstalling(true);
    setInstallLog("Installing npm packages...");
    setError("");
    try {
      const result = await invoke<string>("install_npm_packages");
      setInstallLog(result);
      await check();
    } catch (e) {
      setError(String(e));
      setInstallLog("");
    } finally {
      setInstalling(false);
    }
  };

  const getStepStatus = (key: Step["key"]): StepStatus => {
    if (checking) return "checking";
    if (!status) return "error";
    return status[key] ? "ok" : "missing";
  };

  const allOk = status?.all_ok ?? false;

  return (
    <div className="flex h-screen flex-col items-center justify-center bg-background p-8">
      <div className="w-full max-w-md space-y-8">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <img src="/images/logo-sm.png" alt="GinBrowser" className="w-16 h-16" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
          </div>
          <h1 className="text-2xl font-bold text-foreground" style={{ fontFamily: 'var(--font-heading)' }}>
            GinBrowser
          </h1>
          <p className="text-sm text-muted-foreground">
            Kiểm tra dependencies trước khi khởi động
          </p>
        </div>

        {/* Steps */}
        <div className="space-y-3">
          {steps.map((step) => {
            const stepStatus = installing && step.key === "npm_packages"
              ? "installing"
              : getStepStatus(step.key);

            return (
              <div
                key={step.key}
                className={cn(
                  "flex items-center gap-4 rounded-xl border p-4 transition-colors",
                  stepStatus === "ok" && "border-green-500/30 bg-green-500/5",
                  stepStatus === "missing" && "border-destructive/30 bg-destructive/5",
                  stepStatus === "checking" || stepStatus === "installing"
                    ? "border-border bg-muted/30"
                    : "",
                )}
              >
                {/* Icon */}
                <div
                  className={cn(
                    "rounded-lg p-2",
                    stepStatus === "ok" && "bg-green-500/10 text-green-500",
                    stepStatus === "missing" && "bg-destructive/10 text-destructive",
                    (stepStatus === "checking" || stepStatus === "installing") &&
                      "bg-muted text-muted-foreground",
                  )}
                >
                  {step.icon}
                </div>

                {/* Text */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm text-foreground">
                      {step.label}
                    </span>
                    {step.key === "node" && status?.node_version && (
                      <span className="text-xs text-muted-foreground font-mono">
                        {status.node_version}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {stepStatus === "missing" && step.helpText
                      ? step.helpText
                      : step.description}
                  </p>
                </div>

                {/* Status / Action */}
                <div className="shrink-0">
                  {stepStatus === "checking" && (
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  )}
                  {stepStatus === "ok" && (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  )}
                  {stepStatus === "missing" && !step.fixable && (
                    <XCircle className="h-5 w-5 text-destructive" />
                  )}
                  {stepStatus === "missing" && step.fixable && (
                    <button
                      onClick={installPackages}
                      disabled={installing}
                      className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
                    >
                      {step.fixLabel}
                    </button>
                  )}
                  {stepStatus === "installing" && (
                    <Loader2 className="h-5 w-5 animate-spin text-primary" />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Install log */}
        {installLog && (
          <div className="rounded-lg bg-muted p-3 font-mono text-xs text-muted-foreground">
            {installLog}
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={check}
            disabled={checking}
            className="flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors disabled:opacity-50"
          >
            <RefreshCw className={cn("h-4 w-4", checking && "animate-spin")} />
            Recheck
          </button>

          <button
            onClick={onComplete}
            disabled={!allOk}
            className={cn(
              "flex-1 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors",
              allOk
                ? "bg-primary text-primary-foreground hover:bg-primary/90"
                : "bg-muted text-muted-foreground cursor-not-allowed",
            )}
          >
            {allOk ? "🚀 Launch App" : "Waiting for dependencies..."}
          </button>
        </div>

        {/* Skip */}
        {!allOk && !checking && (
          <p className="text-center text-xs text-muted-foreground">
            <button
              onClick={onComplete}
              className="underline underline-offset-2 hover:text-foreground transition-colors"
            >
              Skip anyway
            </button>{" "}
            — một số tính năng có thể không hoạt động
          </p>
        )}
      </div>
    </div>
  );
}
