import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { MeshConnection, humanSize, type FileMeta, type MemberInfo } from "@/lib/webrtc";
import { AdSenseSlot, useAdSettings } from "@/components/AdSense";
import { Cable, Copy, Upload, Download, X, CheckCircle2, ArrowLeft, Check, Users, ShieldCheck, ShieldAlert, PlayCircle, Clock, Send, AlertTriangle, ListChecks, Wifi } from "lucide-react";

export const Route = createFileRoute("/channel/$code")({ component: ChannelPage });

function StatusStepper({ status, t }: { status: "connecting" | "waiting" | "connected" | "ended"; t: (k: any) => string }) {
  const order = ["waiting", "connecting", "connected", "ended"] as const;
  const activeIdx = status === "waiting" ? 0 : status === "connecting" ? 1 : status === "connected" ? 2 : 3;
  const steps = [
    { key: "waiting", label: t("stepWaiting") },
    { key: "connecting", label: t("stepConnecting") },
    { key: "connected", label: t("stepConnected") },
    { key: "ended", label: t("stepEnded") },
  ];
  const pct = status === "ended" ? 100 : status === "connected" ? 100 : status === "connecting" ? 60 : 20;
  return (
    <div className="surface p-5 space-y-4">
      <div className="flex items-center justify-between text-xs">
        <span className="uppercase tracking-widest text-muted-foreground">{t("connectionStatus")}</span>
        <span className={`inline-flex items-center gap-1.5 font-medium ${status === "connected" ? "text-emerald-600" : status === "ended" ? "text-destructive" : "text-amber-600"}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${status === "connected" ? "bg-emerald-500 animate-pulse" : status === "ended" ? "bg-destructive" : "bg-amber-500 animate-pulse"}`} />
          {steps[activeIdx].label}
        </span>
      </div>
      <div className="h-1 w-full bg-secondary rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-500 ${status === "ended" ? "bg-destructive" : status === "connected" ? "bg-emerald-500" : "bg-amber-500"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="grid grid-cols-4 gap-2 text-[10px] uppercase tracking-widest">
        {steps.map((s, i) => {
          const done = status !== "ended" && i < activeIdx;
          const cur = i === activeIdx;
          const isEndStep = s.key === "ended";
          return (
            <div key={s.key} className="flex flex-col items-center gap-1.5">
              <span className={`w-5 h-5 rounded-full inline-flex items-center justify-center border ${
                cur ? (isEndStep ? "bg-destructive text-destructive-foreground border-destructive" : "bg-foreground text-background border-foreground")
                    : done ? "bg-emerald-500 text-white border-emerald-500"
                    : "bg-background text-muted-foreground border-border"
              }`}>
                {done ? <Check className="w-3 h-3" /> : <span className="text-[9px] tabular-nums">{i + 1}</span>}
              </span>
              <span className={`${cur ? "text-foreground" : "text-muted-foreground"} text-center leading-tight`}>{s.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type PeerProgress = { peerId: string; peerName: string; sent: number; status: "sending" | "done" | "failed"; error?: string };
type OutFile = {
  id: string;
  name: string;
  size: number;
  done: boolean;
  sha?: string;
  startedAt: number;
  endedAt?: number;
  peers: PeerProgress[];
};
type InFile = {
  meta: FileMeta;
  fromId: string;
  fromName: string;
  received: number;
  blob?: Blob;
  sha?: string;
  ok?: boolean;
  startedAt: number;
  endedAt?: number;
};

function fmtDuration(ms: number) {
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${Math.floor(s % 60)}s`;
}

function fmtTime(ms: number) {
  const d = new Date(ms);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function ChannelPage() {
  const { code } = Route.useParams();
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const { data: ads } = useAdSettings();
  const chPos = ads?.adsense_position_channel ?? "bottom";
  const [status, setStatus] = useState<"connecting" | "waiting" | "connected" | "ended">("connecting");
  const [role, setRole] = useState<"host" | "guest">("guest");
  const [outs, setOuts] = useState<OutFile[]>([]);
  const [ins, setIns] = useState<InFile[]>([]);
  const [members, setMembers] = useState<MemberInfo[]>([]);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [testing, setTesting] = useState(false);
  const [targets, setTargets] = useState<Set<string>>(new Set());
  const meshRef = useRef<MeshConnection | null>(null);
  const channelIdRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const insMetaRef = useRef<Map<string, FileMeta>>(new Map());
  const myIdRef = useRef<string>("");
  const memberNamesRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    let rtChannel: ReturnType<typeof supabase.channel> | null = null;
    if (!localStorage.getItem("guest_token")) {
      localStorage.setItem("guest_token", crypto.randomUUID());
    }
    const guestToken = localStorage.getItem("guest_token")!;
    const myName = user?.email?.split("@")[0] ?? localStorage.getItem("display_name") ?? `Guest-${guestToken.slice(0, 4)}`;
    // unique per-tab id so multiple tabs of the same guest work as separate members
    const myId = `${guestToken.slice(0, 8)}-${crypto.randomUUID().slice(0, 8)}`;
    myIdRef.current = myId;
    (async () => {
      const { data } = await supabase.rpc("find_channel_by_code", { _code: code });
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) { toast.error(t("channelExpired")); nav({ to: "/" }); return; }
      if (cancelled) return;
      channelIdRef.current = row.id;
      if (row.expires_at) setExpiresAt(new Date(row.expires_at).getTime());
      const asHost = user ? row.host_id === user.id : false;
      const asHostGuest = !asHost && !user && (await supabase.from("channels").select("host_token").eq("id", row.id).maybeSingle()).data?.host_token === guestToken;
      const isHost = asHost || asHostGuest;
      setRole(isHost ? "host" : "guest");
      setStatus("waiting");

      // Live realtime updates for this channel row
      rtChannel = supabase
        .channel(`row:channels:${row.id}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "channels", filter: `id=eq.${row.id}` }, (p) => {
          const next = (p.new as { status?: string })?.status;
          if (next === "ended") setStatus("ended");
        })
        .subscribe();

      const mesh = new MeshConnection(code, myId, myName, isHost ? "host" : "guest", {
        onMembersChange: (list) => {
          setMembers(list);
          for (const m of list) memberNamesRef.current.set(m.id, m.name);
          const others = list.filter((m) => m.id !== myId).length;
          setStatus((cur) => {
            if (cur === "ended") return cur;
            if (others === 0) return "waiting";
            return cur === "connected" ? "connected" : "connecting";
          });
          setTargets((prev) => {
            const next = new Set<string>();
            for (const id of prev) if (list.find((m) => m.id === id)) next.add(id);
            return next;
          });
        },
        onAnyConnected: () => {
          setStatus("connected");
          if (channelIdRef.current) {
            supabase.from("channels").update({ status: "connected" }).eq("id", channelIdRef.current).then(() => {});
          }
          supabase.from("event_logs").insert({ event_type: "connection", status: "connected", code, channel_id: row.id, actor: isHost ? "host" : "guest" }).then(() => {});
        },
        onAllDisconnected: () => {
          setStatus((cur) => (cur === "ended" ? cur : "waiting"));
          supabase.from("event_logs").insert({ event_type: "connection", status: "disconnected", code, channel_id: row.id, actor: isHost ? "host" : "guest" }).then(() => {});
        },
        onIncomingFile: (fromId, fromName, meta) => {
          insMetaRef.current.set(meta.id, meta);
          setIns((x) => [...x, { meta, fromId, fromName, received: 0, startedAt: Date.now() }]);
        },
        onFileProgress: (_fromId, id, r) => setIns((x) => x.map((f) => f.meta.id === id ? { ...f, received: r } : f)),
        onFileComplete: (fromId, id, blob, sha, ok) => {
          setIns((x) => x.map((f) => f.meta.id === id ? { ...f, blob, received: f.meta.size, sha, ok, endedAt: Date.now() } : f));
          const meta = insMetaRef.current.get(id);
          if (channelIdRef.current) {
            supabase.from("file_transfers").insert({
              channel_id: channelIdRef.current,
              sender_id: null,
              receiver_id: user?.id ?? null,
              filename: meta?.name ?? "file", size: meta?.size ?? 0, mime: meta?.type ?? null,
              status: ok ? "completed" : "failed", completed_at: new Date().toISOString(),
              checksum: sha, checksum_ok: ok,
            }).then(() => {});
          }
          if (ok) toast.success(`${meta?.name ?? t("download")} — ${t("checksumOk")}`);
          else toast.error(t("checksumFail"));
        },
        onSendStart: (id, name, size, targetIds) => {
          const names = memberNamesRef.current;
          setOuts((x) => [
            ...x.filter((o) => o.id !== id),
            {
              id, name, size, done: false, startedAt: Date.now(),
              peers: targetIds.map((pid) => ({
                peerId: pid,
                peerName: names.get(pid) ?? pid.slice(0, 6),
                sent: 0,
                status: "sending" as const,
              })),
            },
          ]);
        },
        onSendPeerProgress: (id, peerId, sent) => setOuts((x) => x.map((o) =>
          o.id === id ? { ...o, peers: o.peers.map((p) => p.peerId === peerId ? { ...p, sent } : p) } : o
        )),
        onSendPeerDone: (id, peerId) => setOuts((x) => x.map((o) =>
          o.id === id ? { ...o, peers: o.peers.map((p) => p.peerId === peerId ? { ...p, status: "done", sent: o.size } : p) } : o
        )),
        onSendPeerFailed: (id, peerId, error) => setOuts((x) => x.map((o) =>
          o.id === id ? { ...o, peers: o.peers.map((p) => p.peerId === peerId ? { ...p, status: "failed", error } : p) } : o
        )),
        onSendComplete: (id, sha) => setOuts((x) => x.map((f) => f.id === id ? { ...f, done: true, sha, endedAt: Date.now() } : f)),
      });
      meshRef.current = mesh;
      await mesh.start();
    })();
    return () => {
      cancelled = true;
      if (rtChannel) supabase.removeChannel(rtChannel);
      meshRef.current?.close();
      meshRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, user, loading]);

  const send = async (file: File) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (mesh.connectedCount() === 0) { toast.error(t("noneJoined")); return; }
    const targetIds = Array.from(targets);
    try {
      await mesh.sendFile(file, targetIds.length ? targetIds : undefined);
      if (channelIdRef.current) {
        await supabase.from("file_transfers").insert({
          channel_id: channelIdRef.current, sender_id: user?.id ?? null, receiver_id: null,
          filename: file.name, size: file.size, mime: file.type,
          status: "completed", completed_at: new Date().toISOString(),
        });
      }
    } catch (e) { toast.error((e as Error).message); }
  };

  const runSelfTest = async () => {
    if (status !== "connected") { toast.error(t("noneJoined")); return; }
    setTesting(true);
    try {
      const bytes = new Uint8Array(512 * 1024);
      crypto.getRandomValues(bytes);
      const file = new File([bytes], `selftest-${Date.now()}.bin`, { type: "application/octet-stream" });
      await send(file);
      toast.success(t("testDone"));
    } finally { setTesting(false); }
  };

  const copyCode = () => { navigator.clipboard.writeText(code); toast.success(t("copied")); };

  const endChannel = async () => {
    meshRef.current?.close();
    if (channelIdRef.current) {
      await supabase.from("channels").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", channelIdRef.current);
    }
    nav({ to: "/" });
  };

  const download = (f: InFile) => {
    if (!f.blob) return;
    const url = URL.createObjectURL(f.blob);
    const a = document.createElement("a");
    a.href = url; a.download = f.meta.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const toggleTarget = (id: string) => {
    setTargets((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const clearTargets = () => setTargets(new Set());
  const otherMembers = members.filter((m) => m.id !== myIdRef.current);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border sticky top-0 z-30 bg-background/85 backdrop-blur">
        <div className="max-w-3xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition">
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            <Cable className="w-4 h-4" />
            <span>{t("appName")}</span>
          </Link>
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground">{role}</span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-10 space-y-4">
        <StatusStepper status={status} t={t} />

        <div className="surface p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] uppercase tracking-widest text-muted-foreground inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />{t("joinedDevices")} · {members.length}
            </span>
            {expiresAt && status !== "ended" && (
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                {t("expiresIn")} {Math.max(0, Math.floor((expiresAt - now) / 1000))}s
              </span>
            )}
          </div>
          {members.length === 0 ? (
            <div className="text-xs text-muted-foreground">{t("noneJoined")}</div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {members.map((m) => (
                <span key={m.id} className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border border-border bg-secondary">
                  <span className={`w-1.5 h-1.5 rounded-full ${m.role === "host" ? "bg-emerald-500" : "bg-sky-500"} animate-pulse`} />
                  {m.name}
                  {m.id === myIdRef.current && <span className="text-muted-foreground">· {t("you")}</span>}
                  <span className="text-[9px] uppercase tracking-widest text-muted-foreground">{m.role}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="surface p-3 flex items-center gap-2 text-[10px] uppercase tracking-widest text-emerald-600">
          <Wifi className="w-3.5 h-3.5" />{t("lanDirect")}
        </div>

        {otherMembers.length > 0 && (
          <div className="surface p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground inline-flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5" />{t("selectRecipients")}
              </span>
              <button
                type="button"
                onClick={clearTargets}
                className={`text-[10px] uppercase tracking-widest px-2 py-1 rounded-full border transition ${
                  targets.size === 0 ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("everyone")}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {otherMembers.map((m) => {
                const on = targets.has(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleTarget(m.id)}
                    className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border transition ${
                      on ? "bg-foreground text-background border-foreground" : "border-border bg-secondary text-foreground hover:border-foreground/40"
                    }`}
                  >
                    {on && <Check className="w-3 h-3" />}
                    {m.name}
                    <span className="text-[9px] uppercase tracking-widest opacity-70">{m.role}</span>
                  </button>
                );
              })}
            </div>
            <div className="text-[10px] text-muted-foreground">
              {targets.size === 0
                ? `→ ${t("everyone")} (${otherMembers.length})`
                : `→ ${targets.size} / ${otherMembers.length}`}
            </div>
          </div>
        )}

        {chPos === "top" && <AdSenseSlot slot="channel" />}

        <div className="surface p-6 flex items-center justify-between flex-wrap gap-4">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">{t("channelCode")}</div>
            <div className="text-3xl font-mono tracking-[0.35em] font-semibold">{code}</div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={copyCode}><Copy className="w-3.5 h-3.5 me-1.5" />{t("copyCode")}</Button>
            <Button variant="outline" size="sm" onClick={runSelfTest} disabled={status !== "connected" || testing}>
              <PlayCircle className="w-3.5 h-3.5 me-1.5" />{testing ? t("testRunning") : t("runSelfTest")}
            </Button>
            <Button variant="ghost" size="sm" onClick={endChannel} className="text-destructive hover:text-destructive"><X className="w-3.5 h-3.5 me-1.5" />{t("close")}</Button>
          </div>
        </div>

        <div
          className={`surface-muted p-10 text-center transition border-dashed cursor-pointer ${status === "connected" ? "hover:border-accent hover:bg-card" : "opacity-70"}`}
          onClick={() => status === "connected" && fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f && status === "connected") send(f);
          }}
        >
          <input ref={fileInputRef} type="file" hidden onChange={(e) => {
            const f = e.target.files?.[0]; if (f) send(f); e.target.value = "";
          }} />
          <Upload className="w-6 h-6 mx-auto text-muted-foreground mb-3" />
          <div className="font-medium">{t("dropFileHere")}</div>
          <div className="text-xs text-muted-foreground mt-1">
            {status === "connected" ? t("sendFile") : t("noneJoined")}
          </div>
        </div>

        {chPos === "middle" && <AdSenseSlot slot="channel" />}

        {outs.length > 0 && (
          <div className="surface p-5 space-y-3">
            <h3 className="text-xs uppercase tracking-widest text-muted-foreground">{t("sending")}</h3>
            {outs.map((f) => {
              const totalSent = f.peers.reduce((a, p) => a + p.sent, 0);
              const denom = Math.max(1, f.peers.length * f.size);
              const overallPct = Math.floor((totalSent / denom) * 100);
              return (
                <div key={f.id} className="space-y-2 pb-3 border-b border-border last:border-0 last:pb-0">
                  <div className="flex justify-between text-sm">
                    <span className="truncate">{f.name}</span>
                    <span className="text-muted-foreground text-xs inline-flex items-center gap-1">
                      {overallPct}% · {f.peers.length} {t("recipients").toLowerCase()}
                      {f.done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                    </span>
                  </div>
                  <div className="space-y-1.5 ps-2 border-s border-border">
                    {f.peers.map((p) => {
                      const pct = f.size ? Math.floor((p.sent / f.size) * 100) : 0;
                      const color = p.status === "done" ? "text-emerald-600" : p.status === "failed" ? "text-destructive" : "text-amber-600";
                      const label = p.status === "done" ? t("peerDone") : p.status === "failed" ? t("peerFailed") : t("peerSending");
                      return (
                        <div key={p.peerId} className="space-y-0.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="truncate">→ {p.peerName}</span>
                            <span className={`inline-flex items-center gap-1 ${color}`}>
                              {humanSize(p.sent)} / {humanSize(f.size)} · {pct}% · {label}
                              {p.status === "failed" && <AlertTriangle className="w-3 h-3" />}
                            </span>
                          </div>
                          <Progress value={pct} className="h-1" />
                        </div>
                      );
                    })}
                  </div>
                  {f.done && f.sha && (
                    <div className="text-[10px] font-mono text-muted-foreground inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3 h-3 text-emerald-500" />
                      {t("checksum")}: {f.sha.slice(0, 16)}… · {t("duration")} {fmtDuration((f.endedAt ?? Date.now()) - f.startedAt)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {ins.length > 0 && (
          <div className="surface p-5 space-y-3">
            <h3 className="text-xs uppercase tracking-widest text-muted-foreground">{t("receiving")}</h3>
            {ins.map((f) => (
              <div key={f.meta.id} className="space-y-1.5">
                <div className="flex justify-between text-sm items-center">
                  <span className="truncate">{f.meta.name} <span className="text-muted-foreground text-xs">· {f.fromName}</span></span>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground text-xs">{humanSize(f.received)} / {humanSize(f.meta.size)} · {f.meta.size ? Math.floor((f.received / f.meta.size) * 100) : 0}%</span>
                    {f.blob && <Button size="sm" variant="outline" onClick={() => download(f)}><Download className="w-3.5 h-3.5 me-1.5" />{t("download")}</Button>}
                  </div>
                </div>
                <Progress value={f.meta.size ? (f.received / f.meta.size) * 100 : 0} className="h-1" />
                {f.blob && f.sha && (
                  <div className={`text-[10px] font-mono inline-flex items-center gap-1.5 ${f.ok ? "text-emerald-600" : "text-destructive"}`}>
                    {f.ok ? <ShieldCheck className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
                    {f.ok ? t("checksumOk") : t("checksumFail")} · {f.sha.slice(0, 16)}…
                    {f.endedAt && <> · {t("duration")} {fmtDuration(f.endedAt - f.startedAt)}</>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {(outs.length > 0 || ins.length > 0) && (
          <div className="surface p-5 space-y-2">
            <h3 className="text-xs uppercase tracking-widest text-muted-foreground inline-flex items-center gap-1.5">
              <ListChecks className="w-3.5 h-3.5" />{t("transferLog")}
            </h3>
            <div className="overflow-x-auto -mx-2">
              <table className="w-full text-xs">
                <thead className="text-[10px] uppercase tracking-widest text-muted-foreground">
                  <tr>
                    <th className="text-start px-2 py-1.5">{t("sender")}</th>
                    <th className="text-start px-2 py-1.5">{t("file")}</th>
                    <th className="text-start px-2 py-1.5">{t("size")}</th>
                    <th className="text-start px-2 py-1.5">{t("started")}</th>
                    <th className="text-start px-2 py-1.5">{t("duration")}</th>
                    <th className="text-start px-2 py-1.5">{t("result")}</th>
                  </tr>
                </thead>
                <tbody>
                  {outs.map((o) => (
                    <tr key={`o-${o.id}`} className="border-t border-border">
                      <td className="px-2 py-1.5">{t("you")}</td>
                      <td className="px-2 py-1.5 truncate max-w-[160px]">{o.name}</td>
                      <td className="px-2 py-1.5">{humanSize(o.size)}</td>
                      <td className="px-2 py-1.5">{fmtTime(o.startedAt)}</td>
                      <td className="px-2 py-1.5">{fmtDuration((o.endedAt ?? now) - o.startedAt)}</td>
                      <td className="px-2 py-1.5">
                        <div className="flex flex-wrap gap-1">
                          {o.peers.map((p) => (
                            <span
                              key={p.peerId}
                              title={p.error ?? ""}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] ${
                                p.status === "done" ? "border-emerald-500/40 text-emerald-600" :
                                p.status === "failed" ? "border-destructive/40 text-destructive" :
                                "border-amber-500/40 text-amber-600"
                              }`}
                            >
                              {p.peerName} · {p.status === "done" ? "✓" : p.status === "failed" ? "✗" : `${o.size ? Math.floor((p.sent / o.size) * 100) : 0}%`}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {ins.map((i) => (
                    <tr key={`i-${i.meta.id}`} className="border-t border-border">
                      <td className="px-2 py-1.5">{i.fromName}</td>
                      <td className="px-2 py-1.5 truncate max-w-[160px]">{i.meta.name}</td>
                      <td className="px-2 py-1.5">{humanSize(i.meta.size)}</td>
                      <td className="px-2 py-1.5">{fmtTime(i.startedAt)}</td>
                      <td className="px-2 py-1.5">{fmtDuration((i.endedAt ?? now) - i.startedAt)}</td>
                      <td className="px-2 py-1.5">
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] ${
                          i.blob ? (i.ok ? "border-emerald-500/40 text-emerald-600" : "border-destructive/40 text-destructive")
                                : "border-amber-500/40 text-amber-600"
                        }`}>
                          {t("you")} · {i.blob ? (i.ok ? "✓" : "✗") : `${i.meta.size ? Math.floor((i.received / i.meta.size) * 100) : 0}%`}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {chPos === "bottom" && <AdSenseSlot slot="channel" />}
      </main>
    </div>
  );
}