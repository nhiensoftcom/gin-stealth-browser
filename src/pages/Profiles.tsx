import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useStore, Profile } from "../store";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Progress } from "../components/ui/progress";
import { ShineBorder } from "../components/magicui/shine-border";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { cn } from "../lib/utils";
import {
  Plus,
  Trash2,
  Flame,
  Globe,
  Snowflake,
  Fingerprint,
} from "lucide-react";

// ─── Zod Schema ─────────────────────────────────────────────
const profileSchema = z.object({
  name: z.string().min(1, "Name is required").max(64, "Name too long"),
  proxy: z.string()
    .refine(
      (val) => !val || /^(socks[45]?|https?):\/\/.+/.test(val),
      "Must be a valid proxy URL (e.g. socks5://user:pass@host:port)"
    )
    .optional()
    .or(z.literal("")),
  notes: z.string().max(500, "Notes too long").optional().or(z.literal("")),
});

type ProfileFormData = z.infer<typeof profileSchema>;

export default function Profiles() {
  const { profiles, setProfiles } = useStore();
  const [showCreate, setShowCreate] = useState(false);
  const [warmingIds, setWarmingIds] = useState<Set<string>>(new Set());
  const [warmProgress, setWarmProgress] = useState<Record<string, any>>({});

  const refreshProfiles = async () => {
    const p = await invoke<Profile[]>("get_profiles");
    setProfiles(p);
  };

  useEffect(() => {
    refreshProfiles();
  }, []);

  useEffect(() => {
    if (warmingIds.size === 0) return;
    const interval = setInterval(async () => {
      const stillWarming = new Set<string>();
      for (const id of warmingIds) {
        try {
          const result = await invoke<any>("get_warm_status", { id });
          setWarmProgress((prev) => ({ ...prev, [id]: result }));
          if (result.warming) stillWarming.add(id);
        } catch { /* ignore */ }
      }
      if (stillWarming.size !== warmingIds.size) {
        setWarmingIds(stillWarming);
        refreshProfiles();
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [warmingIds]);

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete profile "${name}"?`)) return;
    await invoke("delete_profile", { id });
    refreshProfiles();
  };

  const handleWarm = async (id: string, intensity: string) => {
    try {
      await invoke("warm_profile", { id, intensity });
      setWarmingIds((prev) => new Set(prev).add(id));
    } catch (e: any) {
      alert(e);
    }
  };

  const getWarmLabel = (p: Profile): "warm" | "cold" | "warming" => {
    if (warmingIds.has(p.id)) return "warming";
    if (p.warm_status?.last_warmed) return "warm";
    return "cold";
  };

  return (
    <div className="flex-1 overflow-y-auto p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6" data-tauri-drag-region>
        <div>
          <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: 'var(--font-heading)' }}>Profiles</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {profiles.length} browser profile{profiles.length !== 1 && "s"} configured
          </p>
        </div>
        <Button onClick={() => setShowCreate(true)} className="gap-2 bg-primary hover:bg-primary/90">
          <Plus size={16} /> New Profile
        </Button>
      </div>

      {/* Empty state */}
      {profiles.length === 0 ? (
        <ShineBorder borderRadius={16} color={["#10B981", "#06B6D4"]} duration={14}>
          <div className="flex flex-col items-center justify-center py-16">
            <div className="w-16 h-16 rounded-2xl bg-primary/5 flex items-center justify-center mb-4 glow-emerald-sm">
              <Fingerprint size={32} className="text-primary/40" />
            </div>
            <h3 className="text-lg font-semibold mb-1" style={{ fontFamily: 'var(--font-heading)' }}>No profiles yet</h3>
            <p className="text-sm text-muted-foreground mb-4">Create your first browser profile to get started</p>
            <Button onClick={() => setShowCreate(true)} className="gap-2 bg-primary hover:bg-primary/90">
              <Plus size={16} /> Create Profile
            </Button>
          </div>
        </ShineBorder>
      ) : (
        <div className="flex flex-col gap-2.5">
          {profiles.map((p) => {
            const warmLabel = getWarmLabel(p);
            const progress = warmProgress[p.id];
            const maxPages = progress?.status?.intensity === "heavy" ? 25 : progress?.status?.intensity === "medium" ? 12 : 5;
            const pagesVisited = progress?.status?.pagesVisited || 0;
            const progressValue = Math.min((pagesVisited / maxPages) * 100, 100);

            return (
              <Card key={p.id} className={cn("transition-all duration-200 hover:border-border/80", warmLabel === "warming" && "border-amber-500/20")}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-4">
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-sm font-bold",
                      warmLabel === "warm" || warmLabel === "warming"
                        ? "bg-amber-500/10 text-amber-500"
                        : "bg-primary/10 text-primary"
                    )}>
                      {p.name.charAt(0).toUpperCase()}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-sm font-semibold truncate" style={{ fontFamily: 'var(--font-heading)' }}>{p.name}</span>
                        {warmLabel === "warm" && <Badge variant="warm" className="gap-1"><Flame size={10} /> Warm</Badge>}
                        {warmLabel === "cold" && <Badge variant="cold" className="gap-1"><Snowflake size={10} /> Cold</Badge>}
                        {warmLabel === "warming" && <Badge variant="warm" className="gap-1 animate-pulse"><Flame size={10} /> Warming...</Badge>}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        {p.proxy && <span className="flex items-center gap-1"><Globe size={11} /> {p.proxy}</span>}
                        <span className="font-mono opacity-60">{p.id.slice(0, 8)}...</span>
                        {p.warm_status?.pages_visited ? <span>{p.warm_status.pages_visited} pages visited</span> : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {warmLabel !== "warming" ? (
                        <WarmSelect onSelect={(i) => handleWarm(p.id, i)} />
                      ) : (
                        <span className="text-xs text-amber-500 animate-pulse px-2">Warming...</span>
                      )}
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(p.id, p.name)} className="h-9 w-9 text-muted-foreground hover:text-destructive">
                        <Trash2 size={16} />
                      </Button>
                    </div>
                  </div>

                  {warmLabel === "warming" && progress?.status && (
                    <div className="mt-3 pt-3 border-t border-border">
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="text-amber-500">{pagesVisited} pages visited</span>
                        <span className="text-muted-foreground">{Math.round(progress.status.elapsedSeconds || 0)}s elapsed</span>
                      </div>
                      <Progress value={progressValue} className="h-1.5 bg-amber-500/10 [&>div]:bg-amber-500" />
                    </div>
                  )}

                  {p.notes && <div className="mt-3 pt-3 border-t border-border text-xs text-muted-foreground">{p.notes}</div>}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <CreateProfileDialog open={showCreate} onOpenChange={setShowCreate} onCreated={refreshProfiles} />
    </div>
  );
}

function WarmSelect({ onSelect }: { onSelect: (intensity: string) => void }) {
  return (
    <Select onValueChange={onSelect}>
      <SelectTrigger className="w-[120px] h-9 text-xs gap-1.5 border-amber-500/30 text-amber-500 bg-amber-500/5 hover:bg-amber-500/10">
        <Flame size={14} />
        <SelectValue placeholder="Warm" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="light">Light (5p)</SelectItem>
        <SelectItem value="medium">Medium (12p)</SelectItem>
        <SelectItem value="heavy">Heavy (25p)</SelectItem>
      </SelectContent>
    </Select>
  );
}

function CreateProfileDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: "", proxy: "", notes: "" },
  });

  const [serverError, setServerError] = useState("");

  const onSubmit = async (data: ProfileFormData) => {
    setServerError("");
    try {
      await invoke("create_profile", {
        name: data.name.trim(),
        proxy: data.proxy?.trim() || null,
        notes: data.notes?.trim() || "",
      });
      onCreated();
      onOpenChange(false);
      reset();
    } catch (e: any) {
      setServerError(String(e));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) reset(); }}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle style={{ fontFamily: 'var(--font-heading)' }}>New Profile</DialogTitle>
          <DialogDescription>Create a new browser profile with its own fingerprint and storage.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 mt-2">
          <div className="space-y-2">
            <Label htmlFor="name">Name *</Label>
            <Input id="name" autoFocus placeholder="e.g. Facebook Account 1" {...register("name")} />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="proxy">Proxy</Label>
            <Input id="proxy" placeholder="socks5://user:pass@host:port" {...register("proxy")} />
            {errors.proxy && <p className="text-xs text-destructive">{errors.proxy.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="notes">Notes</Label>
            <textarea
              id="notes"
              placeholder="Optional notes..."
              rows={2}
              className="flex w-full rounded-xl border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 resize-y transition-colors"
              {...register("notes")}
            />
            {errors.notes && <p className="text-xs text-destructive">{errors.notes.message}</p>}
          </div>
          {serverError && (
            <div className="px-3 py-2 bg-destructive/10 border border-destructive/30 rounded-xl text-xs text-destructive">{serverError}</div>
          )}
          <DialogFooter className="mt-2">
            <Button type="button" variant="outline" onClick={() => { onOpenChange(false); reset(); }}>Cancel</Button>
            <Button type="submit" disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
              {isSubmitting ? "Creating..." : "Create Profile"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
