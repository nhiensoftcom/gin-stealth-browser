import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useStore } from "../store";
import CopyButton from "../components/CopyButton";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { ShineBorder } from "../components/magicui/shine-border";
import { MorphingText } from "../components/magicui/morphing-text";
import { cn } from "../lib/utils";
import {
  Activity,
  Power,
  PowerOff,
  Users,
  Flame,
  Snowflake,
  Server,
  BookOpen,
  Plus,
  Fingerprint,
  Eye,
  EyeOff,
} from "lucide-react";

const heroVideo = "/images/hero-bg.webm";
const heroVideoFallback = "/images/hero-bg.mp4";
const heroImage = "/images/hero-bg.jpg";

const morphingTexts = [
  "Stay Undetected",
  "Manage Profiles",
  "Mask Fingerprints",
  "Control Sessions",
  "Browse Safely",
];

export default function Dashboard() {
  const { apiStatus, setApiStatus, profiles, setProfiles, setPage } = useStore();
  const [videoError, setVideoError] = useState(false);

  useEffect(() => {
    invoke("get_profiles").then((p: any) => setProfiles(p));
    invoke("get_api_status").then((s: any) => setApiStatus(s));

    const interval = setInterval(() => {
      invoke("get_api_status").then((s: any) => setApiStatus(s));
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  const [serverError, setServerError] = useState("");

  const handleToggle = async () => {
    setServerError("");
    try {
      if (apiStatus.running) {
        const s = await invoke<any>("stop_api_server");
        setApiStatus(s);
      } else {
        const s = await invoke<any>("start_api_server");
        setApiStatus(s);
      }
    } catch (e: any) {
      setServerError(String(e));
    }
  };

  const warmCount = profiles.filter((p) => p.warm_status?.last_warmed).length;
  const coldCount = profiles.length - warmCount;
  const apiUrl = `http://localhost:${apiStatus.port}`;

  return (
    <div className="flex-1 overflow-y-auto p-6">
      {/* Hero Section with Video Background */}
      <div className="hero-video-container rounded-2xl mb-6 min-h-[240px] relative">
        {!videoError ? (
          <video
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-cover rounded-2xl"
            onError={() => setVideoError(true)}
          >
            <source src={heroVideo} type="video/webm" />
            <source src={heroVideoFallback} type="video/mp4" />
          </video>
        ) : (
          <img
            src={heroImage}
            alt=""
            className="absolute inset-0 w-full h-full object-cover rounded-2xl"
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
        )}

        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/60 to-black/80 rounded-2xl pointer-events-none" />

        <div className="relative z-10 p-6 flex flex-col justify-between min-h-[240px]">
          <div data-tauri-drag-region>
            <div className="flex items-center gap-2 mb-3">
              <img src="/images/logo-sm.png" alt="" className="w-7 h-7" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
              <span className="text-xs font-medium text-primary/80 uppercase tracking-widest" style={{ fontFamily: 'var(--font-heading)' }}>
                Command Center
              </span>
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight mb-1" style={{ fontFamily: 'var(--font-heading)' }}>
              GinBrowser
            </h1>
            <div className="h-7">
              <MorphingText
                texts={morphingTexts}
                className="text-sm text-primary/70 font-medium"
                morphTime={1.2}
                cooldownTime={2.5}
              />
            </div>
          </div>

          {/* Server Control - Glassmorphic */}
          <div className="glass-card rounded-xl p-4 mt-4 relative z-20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={cn(
                  "w-10 h-10 rounded-xl flex items-center justify-center",
                  apiStatus.running ? "bg-primary/15 glow-emerald-sm" : "bg-white/5"
                )}>
                  <Server size={20} className={apiStatus.running ? "text-primary" : "text-white/40"} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-white">API Server</h2>
                    <Badge
                      variant={apiStatus.running ? "success" : "outline"}
                      className={cn(
                        "gap-1.5 text-[10px]",
                        !apiStatus.running && "border-white/20 text-white/50"
                      )}
                    >
                      <span className={cn(
                        "w-1.5 h-1.5 rounded-full",
                        apiStatus.running ? "bg-primary pulse-dot" : "bg-white/30"
                      )} />
                      {apiStatus.running ? "Running" : "Stopped"}
                    </Badge>
                  </div>
                  {apiStatus.running ? (
                    <div className="flex items-center gap-2 mt-1">
                      <code className="text-xs text-primary/80 font-mono">{apiUrl}</code>
                      <CopyButton text={apiUrl} label="Copy" />
                      {apiStatus.pid && (
                        <span className="text-[10px] text-white/30 font-mono">PID: {apiStatus.pid}</span>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-white/30 mt-0.5">Click Start to launch the API server</p>
                  )}
                </div>
              </div>
              <Button
                onClick={handleToggle}
                variant={apiStatus.running ? "destructive" : "default"}
                className={cn("gap-2 relative z-30", !apiStatus.running && "bg-primary hover:bg-primary/90 text-white")}
              >
                {apiStatus.running ? <><PowerOff size={16} /> Stop</> : <><Power size={16} /> Start Server</>}
              </Button>
            </div>
            {serverError && (
              <div className="mt-3 rounded-lg bg-red-500/10 border border-red-500/20 px-3 py-2 text-xs text-red-300">
                {serverError}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bento Grid Stats with ShineBorder */}
      <div className="grid grid-cols-4 gap-3 mb-6">
        <ShineBorder borderRadius={12} color={["#10B981", "#06B6D4"]} duration={10}>
          <BentoStatInner icon={<Users size={20} />} label="Total Profiles" value={profiles.length} color="primary" />
        </ShineBorder>
        <ShineBorder borderRadius={12} color={["#F59E0B", "#EF4444"]} duration={12}>
          <BentoStatInner icon={<Flame size={20} />} label="Warm Profiles" value={warmCount} color="amber" />
        </ShineBorder>
        <ShineBorder borderRadius={12} color={["#3B82F6", "#8B5CF6"]} duration={14}>
          <BentoStatInner icon={<Snowflake size={20} />} label="Cold Profiles" value={coldCount} color="blue" />
        </ShineBorder>
        <ShineBorder borderRadius={12} color={["#10B981", "#14B8A6"]} duration={16}>
          <BentoStatInner icon={<Activity size={20} />} label="API Port" value={apiStatus.port} color="primary" mono />
        </ShineBorder>
      </div>

      {/* Feature Cards with Images */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <FeatureCard image="/images/feature-fingerprint.jpg" icon={<Fingerprint size={16} />} title="Fingerprint Masking" description="Unique browser fingerprints per profile" />
        <FeatureCard image="/images/feature-profiles.jpg" icon={<EyeOff size={16} />} title="Multi-Identity" description="Isolated browser environments" />
        <FeatureCard image="/images/feature-stealth.jpg" icon={<Eye size={16} />} title="Anti-Detection" description="Bypass bot detection systems" />
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-3 mb-6">
        <Card className="cursor-pointer hover:border-primary/30 transition-all duration-200 group" onClick={() => setPage("api-docs")}>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center group-hover:bg-primary/15 transition-colors">
              <BookOpen size={18} className="text-primary" />
            </div>
            <div>
              <div className="text-sm font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>API Documentation</div>
              <div className="text-xs text-muted-foreground">Interactive endpoint reference</div>
            </div>
          </CardContent>
        </Card>
        <Card className="cursor-pointer hover:border-primary/30 transition-all duration-200 group" onClick={() => setPage("profiles")}>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center group-hover:bg-primary/15 transition-colors">
              <Plus size={18} className="text-primary" />
            </div>
            <div>
              <div className="text-sm font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>Manage Profiles</div>
              <div className="text-xs text-muted-foreground">Create and warm browser profiles</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Reference */}
      <Card>
        <CardContent className="p-5">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3" style={{ fontFamily: 'var(--font-heading)' }}>
            Quick Reference
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {[
              { method: "POST", path: "/sessions/create" },
              { method: "POST", path: "/sessions/{id}/navigate" },
              { method: "POST", path: "/sessions/{id}/screenshot" },
              { method: "POST", path: "/sessions/{id}/extract" },
            ].map((ep) => (
              <div key={ep.path} className="flex items-center gap-3 px-3 py-2.5 bg-muted/50 rounded-lg">
                <Badge variant="success" className="font-mono text-[10px] px-1.5 py-0">{ep.method}</Badge>
                <span className="text-xs text-muted-foreground font-mono truncate">{ep.path}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function BentoStatInner({ icon, label, value, color, mono }: {
  icon: React.ReactNode; label: string; value: number;
  color: "primary" | "amber" | "blue"; mono?: boolean;
}) {
  const colorMap = {
    primary: { bg: "bg-primary/10", text: "text-primary" },
    amber: { bg: "bg-amber-500/10", text: "text-amber-500" },
    blue: { bg: "bg-blue-400/10", text: "text-blue-400" },
  };
  const c = colorMap[color];
  return (
    <div className="p-4">
      <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center mb-3", c.bg)}>
        <span className={c.text}>{icon}</span>
      </div>
      <div className={cn("text-2xl font-bold tracking-tight", mono && "font-mono")} style={{ fontFamily: mono ? undefined : 'var(--font-heading)' }}>
        {value}
      </div>
      <div className="text-[11px] text-muted-foreground mt-0.5">{label}</div>
    </div>
  );
}

function FeatureCard({ image, icon, title, description }: {
  image: string; icon: React.ReactNode; title: string; description: string;
}) {
  const [imgError, setImgError] = useState(false);
  return (
    <ShineBorder borderRadius={12} color={["#10B981", "#06B6D4"]} duration={20} borderWidth={1}>
      <div className="overflow-hidden">
        <div className="h-28 relative overflow-hidden bg-muted/30">
          {!imgError ? (
            <img src={image} alt={title} className="w-full h-full object-cover opacity-70 hover:opacity-90 hover:scale-105 transition-all duration-500" onError={() => setImgError(true)} loading="lazy" />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/5 to-primary/10">
              <span className="text-primary/30">{icon}</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-card via-transparent to-transparent" />
        </div>
        <div className="px-4 pb-4 pt-2">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-primary">{icon}</span>
            <span className="text-sm font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>{title}</span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
        </div>
      </div>
    </ShineBorder>
  );
}
