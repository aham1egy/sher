import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Cable, Shield, LogOut, LayoutDashboard, Radio, FileText, Megaphone, Settings2, ScrollText, UserCog } from "lucide-react";
import { humanSize } from "@/lib/webrtc";

export const Route = createFileRoute("/admin")({ component: AdminPage });

type Settings = {
  adsense_client?: string;
  adsense_slot_home?: string;
  adsense_slot_channel?: string;
  adsense_enabled?: boolean;
  adsense_position_home?: string;
  adsense_position_channel?: string;
  adsense_show_home?: boolean;
  adsense_show_channel?: boolean;
  channels_enabled?: boolean;
  max_file_mb?: number;
};

type Tab = "overview" | "channels" | "files" | "logs" | "ads" | "account" | "settings";

function AdminPage() {
  const { t } = useI18n();
  const { user, isAdmin, loading } = useAuth();
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>("overview");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [channels, setChannels] = useState<any[]>([]);
  const [files, setFiles] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [logFilter, setLogFilter] = useState<string>("all");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!user) { nav({ to: "/auth" }); return; }
    if (!isAdmin) { toast.error("Forbidden"); nav({ to: "/" }); return; }
    (async () => {
      const [{ data: s }, { data: c }, { data: f }, { data: l }] = await Promise.all([
        supabase.from("admin_settings").select("*").eq("id", 1).maybeSingle(),
        supabase.from("channels").select("*").order("created_at", { ascending: false }).limit(200),
        supabase.from("file_transfers").select("*").order("created_at", { ascending: false }).limit(200),
        supabase.from("event_logs").select("*").order("created_at", { ascending: false }).limit(500),
      ]);
      setSettings((s ?? {}) as Settings);
      setChannels(c ?? []);
      setFiles(f ?? []);
      setLogs(l ?? []);
    })();
  }, [user, isAdmin, loading, nav]);

  const saveSettings = async () => {
    if (!settings) return;
    const { error } = await supabase.from("admin_settings").update({
      adsense_client: settings.adsense_client ?? "",
      adsense_slot_home: settings.adsense_slot_home ?? "",
      adsense_slot_channel: settings.adsense_slot_channel ?? "",
      adsense_enabled: !!settings.adsense_enabled,
      adsense_position_home: settings.adsense_position_home ?? "middle",
      adsense_position_channel: settings.adsense_position_channel ?? "bottom",
      adsense_show_home: settings.adsense_show_home ?? true,
      adsense_show_channel: settings.adsense_show_channel ?? true,
      channels_enabled: settings.channels_enabled ?? true,
      max_file_mb: settings.max_file_mb ?? 2048,
      updated_at: new Date().toISOString(),
    }).eq("id", 1);
    if (error) return toast.error(error.message);
    toast.success(t("saved"));
  };

  if (!settings) return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">{t("loading")}</div>;

  const connected = channels.filter((c) => c.status === "connected").length;
  const active = channels.filter((c) => c.status !== "ended").length;

  const nav_items: { id: Tab; icon: any; label: string }[] = [
    { id: "overview", icon: LayoutDashboard, label: t("stats") },
    { id: "channels", icon: Radio, label: t("channelsList") },
    { id: "files", icon: FileText, label: t("files") },
    { id: "logs", icon: ScrollText, label: t("logs") },
    { id: "ads", icon: Megaphone, label: t("adsense") },
    { id: "account", icon: UserCog, label: t("adminAccount") },
    { id: "settings", icon: Settings2, label: t("settings") },
  ];

  const filteredLogs = logFilter === "all" ? logs : logs.filter((l) => l.event_type === logFilter);
  const logTypes = Array.from(new Set(logs.map((l) => l.event_type)));

  const updateEmail = async () => {
    if (!newEmail) return;
    const { error } = await supabase.auth.updateUser({ email: newEmail });
    if (error) return toast.error(error.message);
    toast.success(t("updated"));
    setNewEmail("");
  };
  const updatePassword = async () => {
    if (!newPassword || newPassword.length < 6) return toast.error("min 6");
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return toast.error(error.message);
    toast.success(t("updated"));
    setNewPassword("");
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border sticky top-0 z-30 bg-background/85 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <span className="w-7 h-7 rounded-md bg-foreground text-background inline-flex items-center justify-center">
              <Cable className="w-4 h-4" />
            </span>
            <span className="tracking-tight">{t("appName")}</span>
            <span className="ms-2 text-[10px] uppercase tracking-widest px-2 py-0.5 rounded bg-secondary text-secondary-foreground inline-flex items-center gap-1">
              <Shield className="w-3 h-3" /> {t("admin")}
            </span>
          </Link>
          <Button variant="ghost" size="sm" onClick={() => supabase.auth.signOut().then(() => nav({ to: "/" }))}>
            <LogOut className="w-4 h-4 me-1.5" />{t("signOut")}
          </Button>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-8 grid md:grid-cols-[220px_1fr] gap-8">
        <aside>
          <nav className="flex md:flex-col gap-1 overflow-x-auto">
            {nav_items.map((n) => (
              <button
                key={n.id}
                onClick={() => setTab(n.id)}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-md text-sm transition whitespace-nowrap ${tab === n.id ? "bg-secondary text-foreground font-medium" : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"}`}
              >
                <n.icon className="w-4 h-4" /> {n.label}
              </button>
            ))}
          </nav>
        </aside>

        <main className="min-w-0">
          {tab === "overview" && (
            <div className="space-y-6">
              <h1 className="text-2xl font-semibold tracking-tight">{t("stats")}</h1>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: t("channelsList"), value: channels.length },
                  { label: t("connected"), value: connected },
                  { label: t("active"), value: active },
                  { label: t("files"), value: files.length },
                ].map((s) => (
                  <div key={s.label} className="surface p-5">
                    <div className="text-xs text-muted-foreground">{s.label}</div>
                    <div className="text-3xl font-semibold mt-2 tabular-nums">{s.value}</div>
                  </div>
                ))}
              </div>
              <div className="surface p-5">
                <h3 className="text-sm font-semibold mb-3">{t("recentChannels")}</h3>
                <div className="space-y-2">
                  {channels.slice(0, 8).map((c) => (
                    <div key={c.id} className="flex items-center justify-between text-sm border-b border-border/60 last:border-0 py-1.5">
                      <span className="font-mono">{c.code}</span>
                      <span className="text-muted-foreground text-xs">{c.status} · {new Date(c.created_at).toLocaleString()}</span>
                    </div>
                  ))}
                  {channels.length === 0 && <div className="text-sm text-muted-foreground">{t("noData")}</div>}
                </div>
              </div>
            </div>
          )}

          {tab === "channels" && (
            <div className="space-y-4">
              <h1 className="text-2xl font-semibold tracking-tight">{t("channelsList")}</h1>
              <div className="surface overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-muted-foreground bg-muted/50">
                    <tr><th className="p-3 text-start font-medium">{t("channelCode")}</th><th className="p-3 text-start font-medium">{t("status")}</th><th className="p-3 text-start font-medium">{t("createdAt")}</th><th className="p-3"></th></tr>
                  </thead>
                  <tbody>
                    {channels.map((c) => (
                      <tr key={c.id} className="border-t border-border">
                        <td className="p-3 font-mono">{c.code}</td>
                        <td className="p-3">
                          <span className={`text-xs px-2 py-0.5 rounded ${c.status === "connected" ? "bg-emerald-500/10 text-emerald-600" : c.status === "ended" ? "bg-muted text-muted-foreground" : "bg-amber-500/10 text-amber-600"}`}>{c.status}</span>
                        </td>
                        <td className="p-3 text-muted-foreground text-xs">{new Date(c.created_at).toLocaleString()}</td>
                        <td className="p-3 text-end">
                          <Button size="sm" variant="ghost" onClick={async () => {
                            const { error } = await supabase.from("channels").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", c.id);
                            if (error) return toast.error(error.message);
                            setChannels((x) => x.map((r) => r.id === c.id ? { ...r, status: "ended" } : r));
                          }}>{t("endChannel")}</Button>
                        </td>
                      </tr>
                    ))}
                    {channels.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">{t("noData")}</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "files" && (
            <div className="space-y-4">
              <h1 className="text-2xl font-semibold tracking-tight">{t("files")}</h1>
              <div className="surface overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-muted-foreground bg-muted/50">
                    <tr><th className="p-3 text-start font-medium">{t("filename")}</th><th className="p-3 text-start font-medium">{t("size")}</th><th className="p-3 text-start font-medium">{t("status")}</th><th className="p-3 text-start font-medium">{t("createdAt")}</th></tr>
                  </thead>
                  <tbody>
                    {files.map((f) => (
                      <tr key={f.id} className="border-t border-border">
                        <td className="p-3 truncate max-w-[240px]">{f.filename}</td>
                        <td className="p-3 tabular-nums">{humanSize(f.size)}</td>
                        <td className="p-3">{f.status}</td>
                        <td className="p-3 text-muted-foreground text-xs">{new Date(f.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                    {files.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">{t("noData")}</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "logs" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <h1 className="text-2xl font-semibold tracking-tight">{t("logs")}</h1>
                <div className="min-w-[180px]">
                  <Select value={logFilter} onValueChange={setLogFilter}>
                    <SelectTrigger><SelectValue placeholder={t("filter")} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t("all")}</SelectItem>
                      {logTypes.map((tp) => (
                        <SelectItem key={tp} value={tp}>{tp}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="surface overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-muted-foreground bg-muted/50">
                    <tr>
                      <th className="p-3 text-start font-medium">{t("eventType")}</th>
                      <th className="p-3 text-start font-medium">{t("status")}</th>
                      <th className="p-3 text-start font-medium">{t("channelCode")}</th>
                      <th className="p-3 text-start font-medium">{t("detail")}</th>
                      <th className="p-3 text-start font-medium">{t("createdAt")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.map((l) => (
                      <tr key={l.id} className="border-t border-border">
                        <td className="p-3 font-medium">{l.event_type}</td>
                        <td className="p-3">
                          <span className={`text-xs px-2 py-0.5 rounded ${
                            l.status === "success" || l.status === "connected" || l.status === "ok"
                              ? "bg-emerald-500/10 text-emerald-600"
                              : l.status === "failed" || l.status === "invalid_code" || l.status === "ended"
                              ? "bg-destructive/10 text-destructive"
                              : "bg-amber-500/10 text-amber-600"
                          }`}>{l.status ?? "-"}</span>
                        </td>
                        <td className="p-3 font-mono text-xs">{l.code ?? "-"}</td>
                        <td className="p-3 text-xs text-muted-foreground truncate max-w-[240px]">{l.actor ? `${l.actor}${l.detail ? " · " + l.detail : ""}` : l.detail ?? "-"}</td>
                        <td className="p-3 text-muted-foreground text-xs">{new Date(l.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                    {filteredLogs.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">{t("noData")}</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "ads" && (
            <div className="space-y-6 max-w-2xl">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">{t("adsense")}</h1>
                <p className="text-sm text-muted-foreground mt-1">أدر إعلانات Google AdSense ومواضعها على كل صفحة.</p>
              </div>

              <div className="surface p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm">{t("adsenseEnabled")}</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">تفعيل عرض الإعلانات في الموقع.</p>
                  </div>
                  <Switch checked={!!settings.adsense_enabled} onCheckedChange={(v) => setSettings({ ...settings, adsense_enabled: v })} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">{t("adsenseClient")}</Label>
                  <Input placeholder="ca-pub-xxxxxxxxxxxxxxxx" value={settings.adsense_client ?? ""} onChange={(e) => setSettings({ ...settings, adsense_client: e.target.value })} />
                </div>
              </div>

              <div className="surface p-6 space-y-5">
                <h3 className="text-sm font-semibold">{t("home")}</h3>
                <div className="flex items-center justify-between">
                  <Label className="text-sm">{t("showAdHome")}</Label>
                  <Switch checked={settings.adsense_show_home ?? true} onCheckedChange={(v) => setSettings({ ...settings, adsense_show_home: v })} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">{t("adsenseSlotHome")}</Label>
                  <Input value={settings.adsense_slot_home ?? ""} onChange={(e) => setSettings({ ...settings, adsense_slot_home: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">{t("adPlacement")}</Label>
                  <Select value={settings.adsense_position_home ?? "middle"} onValueChange={(v) => setSettings({ ...settings, adsense_position_home: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="top">{t("posTop")}</SelectItem>
                      <SelectItem value="middle">{t("posMiddle")}</SelectItem>
                      <SelectItem value="bottom">{t("posBottom")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="surface p-6 space-y-5">
                <h3 className="text-sm font-semibold">{t("channelsList")}</h3>
                <div className="flex items-center justify-between">
                  <Label className="text-sm">{t("showAdChannel")}</Label>
                  <Switch checked={settings.adsense_show_channel ?? true} onCheckedChange={(v) => setSettings({ ...settings, adsense_show_channel: v })} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">{t("adsenseSlotChannel")}</Label>
                  <Input value={settings.adsense_slot_channel ?? ""} onChange={(e) => setSettings({ ...settings, adsense_slot_channel: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">{t("adPlacement")}</Label>
                  <Select value={settings.adsense_position_channel ?? "bottom"} onValueChange={(v) => setSettings({ ...settings, adsense_position_channel: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="top">{t("posTop")}</SelectItem>
                      <SelectItem value="middle">{t("posMiddle")}</SelectItem>
                      <SelectItem value="bottom">{t("posBottom")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button onClick={saveSettings} className="h-10 px-6">{t("save")}</Button>
            </div>
          )}

          {tab === "settings" && (
            <div className="space-y-6 max-w-2xl">
              <h1 className="text-2xl font-semibold tracking-tight">{t("settings")}</h1>
              <div className="surface p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <Label className="text-sm">{t("channelsEnabled")}</Label>
                  <Switch checked={settings.channels_enabled ?? true} onCheckedChange={(v) => setSettings({ ...settings, channels_enabled: v })} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">{t("maxFileMb")}</Label>
                  <Input type="number" value={settings.max_file_mb ?? 2048} onChange={(e) => setSettings({ ...settings, max_file_mb: parseInt(e.target.value) || 0 })} />
                </div>
              </div>
              <Button onClick={saveSettings} className="h-10 px-6">{t("save")}</Button>
            </div>
          )}

          {tab === "account" && (
            <div className="space-y-6 max-w-2xl">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">{t("adminAccount")}</h1>
                <p className="text-sm text-muted-foreground mt-1">{user?.email}</p>
              </div>
              <div className="surface p-6 space-y-4">
                <Label className="text-xs text-muted-foreground">{t("newEmail")}</Label>
                <Input type="email" placeholder={user?.email ?? ""} value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
                <Button onClick={updateEmail} className="h-10 px-6">{t("updateEmail")}</Button>
              </div>
              <div className="surface p-6 space-y-4">
                <Label className="text-xs text-muted-foreground">{t("newPassword")}</Label>
                <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                <Button onClick={updatePassword} className="h-10 px-6">{t("updatePassword")}</Button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}