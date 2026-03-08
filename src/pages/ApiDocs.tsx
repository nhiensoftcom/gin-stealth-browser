import { useState, useCallback } from "react";
import { useStore } from "../store";
import CopyButton from "../components/CopyButton";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Card, CardContent } from "../components/ui/card";
import { LiveTerminal } from "../components/magicui/terminal";
import { cn } from "../lib/utils";
import {
  Play,
  ChevronDown,
  ChevronRight,
  Terminal,
  Trash2,
  PanelBottomClose,
  PanelBottomOpen,
} from "lucide-react";

interface Endpoint {
  method: string;
  path: string;
  desc: string;
  body?: Record<string, any>;
  response?: string;
}

interface LogEntry {
  timestamp: string;
  level: "info" | "warn" | "error" | "success";
  message: string;
}

const endpoints: { section: string; items: Endpoint[] }[] = [
  {
    section: "Sessions",
    items: [
      {
        method: "POST",
        path: "/sessions/create",
        desc: "Create a new browser session",
        body: { profile: "my-profile", proxy: "socks5://host:port", cdpPort: 9222 },
        response: '{ "id": "abc123", "mode": "stealth", "port": 9222 }',
      },
      {
        method: "DELETE",
        path: "/sessions/{id}",
        desc: "Close and destroy a session",
      },
      {
        method: "GET",
        path: "/sessions",
        desc: "List all active sessions",
        response: '{ "sessions": [...] }',
      },
    ],
  },
  {
    section: "Navigation",
    items: [
      {
        method: "POST",
        path: "/sessions/{id}/navigate",
        desc: "Navigate to a URL",
        body: { url: "https://example.com", waitUntil: "domcontentloaded" },
      },
      {
        method: "POST",
        path: "/sessions/{id}/screenshot",
        desc: "Take a screenshot of current page",
        body: { fullPage: false },
        response: '{ "screenshot": "base64..." }',
      },
      {
        method: "POST",
        path: "/sessions/{id}/pdf",
        desc: "Generate PDF of current page",
      },
    ],
  },
  {
    section: "Interaction",
    items: [
      { method: "POST", path: "/sessions/{id}/click", desc: "Click an element", body: { selector: "#btn" } },
      { method: "POST", path: "/sessions/{id}/type", desc: "Type text into element", body: { selector: "input", text: "hello" } },
      { method: "POST", path: "/sessions/{id}/fill", desc: "Fill a form field", body: { selector: "input", value: "hello" } },
      { method: "POST", path: "/sessions/{id}/scroll", desc: "Scroll the page", body: { direction: "down", amount: 500 } },
      { method: "POST", path: "/sessions/{id}/hover", desc: "Hover over element", body: { selector: ".menu" } },
      { method: "POST", path: "/sessions/{id}/select", desc: "Select dropdown option", body: { selector: "select", value: "opt1" } },
      { method: "POST", path: "/sessions/{id}/press", desc: "Press a keyboard key", body: { key: "Enter" } },
      { method: "POST", path: "/sessions/{id}/wait", desc: "Wait for selector or time", body: { selector: ".loaded", timeout: 5000 } },
    ],
  },
  {
    section: "Extraction",
    items: [
      {
        method: "POST",
        path: "/sessions/{id}/extract",
        desc: "Extract page data",
        body: { types: ["meta", "text", "links", "images", "headings"] },
      },
      {
        method: "POST",
        path: "/sessions/{id}/evaluate",
        desc: "Execute JavaScript in page",
        body: { script: "document.title" },
      },
    ],
  },
  {
    section: "Tabs",
    items: [
      { method: "GET", path: "/sessions/{id}/tabs", desc: "List all open tabs" },
      { method: "POST", path: "/sessions/{id}/newTab", desc: "Open a new tab", body: { url: "https://example.com" } },
      { method: "POST", path: "/sessions/{id}/switchTab", desc: "Switch to tab by index", body: { index: 0 } },
      { method: "POST", path: "/sessions/{id}/closeTab", desc: "Close current tab" },
    ],
  },
];

const methodStyles: Record<string, string> = {
  GET: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
  POST: "bg-primary/10 text-primary border-primary/20",
  DELETE: "bg-destructive/10 text-destructive border-destructive/20",
};

function formatTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

export default function ApiDocs() {
  const { apiStatus } = useStore();
  const baseUrl = `http://localhost:${apiStatus.port}`;
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(endpoints.map((e) => e.section))
  );
  const [tryResult, setTryResult] = useState<{ path: string; data: string } | null>(null);
  const [trying, setTrying] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [showLogs, setShowLogs] = useState(true);

  const addLog = useCallback((level: LogEntry["level"], message: string) => {
    setLogs((prev) => [...prev.slice(-200), { timestamp: formatTime(), level, message }]);
  }, []);

  const toggleSection = (s: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });
  };

  const tryEndpoint = async (ep: Endpoint) => {
    if (!apiStatus.running) {
      const msg = "API server is not running. Start it from Dashboard.";
      setTryResult({ path: ep.path, data: `Error: ${msg}` });
      addLog("error", msg);
      return;
    }
    const key = ep.method + ep.path;
    setTrying(key);
    setTryResult(null);
    addLog("info", `${ep.method} ${ep.path}`);

    try {
      const url = baseUrl + ep.path.replace(/\{id\}/g, "test");
      const opts: RequestInit = { method: ep.method, headers: { "Content-Type": "application/json" } };
      if (ep.body && ep.method !== "GET") {
        opts.body = JSON.stringify(ep.body);
      }
      const res = await fetch(url, opts);
      const text = await res.text();
      try {
        const json = JSON.parse(text);
        const formatted = JSON.stringify(json, null, 2);
        setTryResult({ path: ep.path, data: formatted });
        addLog(res.ok ? "success" : "warn", `${res.status} ${ep.path} (${text.length} bytes)`);
      } catch {
        setTryResult({ path: ep.path, data: text });
        addLog(res.ok ? "success" : "warn", `${res.status} ${ep.path}`);
      }
    } catch (e: any) {
      setTryResult({ path: ep.path, data: `Error: ${e.message}` });
      addLog("error", `Failed: ${e.message}`);
    }
    setTrying(null);
  };

  const getCurl = (ep: Endpoint) => {
    const url = baseUrl + ep.path.replace(/\{id\}/g, "SESSION_ID");
    if (ep.method === "GET") return `curl ${url}`;
    if (ep.method === "DELETE") return `curl -X DELETE ${url}`;
    const body = ep.body ? ` -d '${JSON.stringify(ep.body)}'` : "";
    return `curl -X POST ${url} -H "Content-Type: application/json"${body}`;
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="shrink-0 px-6 py-4 border-b border-border bg-background/80 backdrop-blur-lg" data-tauri-drag-region>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight" style={{ fontFamily: 'var(--font-heading)' }}>API Reference</h1>
            <p className="text-muted-foreground text-xs mt-0.5">
              Interactive endpoint documentation
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-xs h-8 px-3 gap-1.5">
              <Terminal size={12} />
              {baseUrl}
            </Badge>
            <CopyButton text={baseUrl} label="Copy URL" />
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 text-xs cursor-pointer"
              onClick={() => setShowLogs(!showLogs)}
            >
              {showLogs ? <PanelBottomClose size={14} /> : <PanelBottomOpen size={14} />}
              Logs
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="flex flex-col gap-3">
          {endpoints.map(({ section, items }) => {
            const expanded = expandedSections.has(section);
            return (
              <div key={section}>
                <button
                  onClick={() => toggleSection(section)}
                  className={cn(
                    "flex items-center gap-2 w-full px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200",
                    "cursor-pointer border border-border bg-card hover:bg-accent",
                    "text-foreground"
                  )}
                  style={{ fontFamily: 'var(--font-heading)' }}
                >
                  {expanded ? <ChevronDown size={16} className="text-muted-foreground" /> : <ChevronRight size={16} className="text-muted-foreground" />}
                  {section}
                  <span className="text-muted-foreground text-xs ml-1 font-normal">({items.length})</span>
                </button>

                {expanded && (
                  <div className="flex flex-col gap-1.5 mt-1.5">
                    {items.map((ep) => {
                      const key = ep.method + ep.path;
                      return (
                        <Card key={key} className="overflow-hidden">
                          <CardContent className="p-0">
                            <div className="flex items-center gap-3 px-4 py-3">
                              <Badge
                                variant="outline"
                                className={cn(
                                  "font-mono text-[11px] font-bold px-2 py-0.5 rounded-md shrink-0",
                                  methodStyles[ep.method]
                                )}
                              >
                                {ep.method}
                              </Badge>
                              <code className="text-sm font-mono flex-1 truncate">
                                {ep.path}
                              </code>
                              <span className="text-xs text-muted-foreground hidden lg:block flex-1">
                                {ep.desc}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <CopyButton text={getCurl(ep)} label="cURL" />
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => tryEndpoint(ep)}
                                  disabled={trying === key}
                                  className="h-8 text-xs gap-1 text-primary hover:text-primary cursor-pointer"
                                >
                                  <Play size={12} />
                                  {trying === key ? "..." : "Try"}
                                </Button>
                              </div>
                            </div>

                            {/* Body */}
                            {ep.body && (
                              <div className="px-4 pb-3 border-t border-border pt-2.5">
                                <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                                  Body
                                </span>
                                <pre className="text-xs text-muted-foreground font-mono mt-1.5 overflow-x-auto bg-muted/50 rounded-lg p-2.5">
                                  {JSON.stringify(ep.body, null, 2)}
                                </pre>
                              </div>
                            )}

                            {/* Response */}
                            {tryResult?.path === ep.path && (
                              <div className="px-4 pb-3 border-t border-border pt-2.5">
                                <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                                  Response
                                </span>
                                <pre className={cn(
                                  "text-xs font-mono mt-1.5 overflow-x-auto max-h-48 overflow-y-auto rounded-lg p-2.5",
                                  tryResult.data.startsWith("Error")
                                    ? "text-destructive bg-destructive/5"
                                    : "text-primary bg-primary/5"
                                )}>
                                  {tryResult.data}
                                </pre>
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Logs Panel */}
      {showLogs && (
        <div className="shrink-0 border-t border-border">
          <div className="flex items-center justify-between px-4 py-2 bg-card/50">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Request Logs
            </span>
            {logs.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-[11px] gap-1 text-muted-foreground cursor-pointer"
                onClick={() => setLogs([])}
              >
                <Trash2 size={10} />
                Clear
              </Button>
            )}
          </div>
          <LiveTerminal
            logs={logs}
            title="API Logs"
            className="border-0 rounded-none"
            maxHeight="180px"
          />
        </div>
      )}
    </div>
  );
}
