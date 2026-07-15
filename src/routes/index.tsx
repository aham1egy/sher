import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { AdSenseSlot, useAdSettings } from "@/components/AdSense";
import { ArrowRight, Cable, Lock, Zap, Globe, Clock } from "lucide-react";

export const Route = createFileRoute("/")({ component: Index });

function genCode() {
  const s = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) out += s[Math.floor(Math.random() * s.length)];
  return out;
}

function Index() {
  const { t, lang, setLang } = useI18n();
  const nav = useNavigate();
  const [joinCode, setJoinCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [recent, setRecent] = useState<{ code: string; role: "host" | "guest"; at: number }[]>([]);
  const { data: ads } = useAdSettings();
  const homePos = ads?.adsense_position_home ?? "middle";

  useEffect(() => {
    if (!localStorage.getItem("guest_token")) {
      localStorage.setItem("guest_token", crypto.randomUUID());
    }
    try {
      const raw = localStorage.getItem("recent_channels");
      if (raw) setRecent(JSON.parse(raw));
    } catch {}
  }, []);

  const pushRecent = (code: string, role: "host" | "guest") => {
    setRecent((prev) => {
      const next = [{ code, role, at: Date.now() }, ...prev.filter((r) => r.code !== code)].slice(0, 8);
      localStorage.setItem("recent_channels", JSON.stringify(next));
      return next;
    });
  };

  const create = async () => {
    setCreating(true);
    try {
      const code = genCode();
      const host_token = localStorage.getItem("guest_token")!;
      const { error } = await supabase.from("channels").insert({
        code, host_id: null, host_token, status: "waiting",
      });
      if (error) throw error;
      supabase.from("event_logs").insert({
        event_type: "channel_created", status: "waiting", code, actor: "host",
      }).then(() => {});
      pushRecent(code, "host");
      toast.success(t("channelCreated"));
      nav({ to: "/channel/$code", params: { code } });
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setCreating(false); }
  };

  const join = async () => {
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    const { data } = await supabase.rpc("find_channel_by_code", { _code: code });
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      supabase.from("event_logs").insert({ event_type: "join_attempt", status: "invalid_code", code, actor: "guest" }).then(() => {});
      return toast.error(t("invalidCode"));
    }
    supabase.from("event_logs").insert({ event_type: "join_attempt", status: "ok", code, channel_id: row.id, actor: "guest" }).then(() => {});
    pushRecent(code, "guest");
    nav({ to: "/channel/$code", params: { code } });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border sticky top-0 z-30 bg-background/85 backdrop-blur">
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <span className="w-7 h-7 rounded-md bg-foreground text-background inline-flex items-center justify-center">
              <Cable className="w-4 h-4" />
            </span>
            <span className="tracking-tight">{t("appName")}</span>
          </Link>
          <Button variant="ghost" size="sm" onClick={() => setLang(lang === "ar" ? "en" : "ar")}>
            <Globe className="w-4 h-4 me-1.5" />{t("switchLang")}
          </Button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6">
        <section className="pt-20 pb-14 text-center relative">
          <div className="absolute inset-x-0 top-0 h-64 grid-bg pointer-events-none -z-10" />
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border bg-card text-xs text-muted-foreground mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-accent" />
            WebRTC · Peer-to-Peer · Zero Storage
          </div>
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight max-w-3xl mx-auto">
            {t("tagline")}
          </h1>
          <p className="text-muted-foreground mt-5 max-w-xl mx-auto leading-relaxed">
            {t("heroDesc")}
          </p>
        </section>

        {homePos === "top" && <AdSenseSlot slot="home" />}

        <section className="grid md:grid-cols-2 gap-4 max-w-3xl mx-auto pb-6">
          <div className="surface p-6">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">01</div>
            <h2 className="text-lg font-semibold mb-1">{t("createChannel")}</h2>
            <p className="text-sm text-muted-foreground mb-5">{t("createDesc")}</p>
            <Button onClick={create} disabled={creating} className="w-full h-11">
              {t("createChannel")} <ArrowRight className="w-4 h-4 ms-1.5 rtl:rotate-180" />
            </Button>
          </div>
          <div className="surface p-6">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">02</div>
            <h2 className="text-lg font-semibold mb-1">{t("joinChannel")}</h2>
            <p className="text-sm text-muted-foreground mb-5">{t("joinDesc")}</p>
            <div className="space-y-2">
              <Input
                placeholder="XXXXXX"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && join()}
                className="h-11 text-center text-lg tracking-[0.35em] font-mono uppercase"
                maxLength={6}
              />
              <Button onClick={join} variant="outline" className="w-full h-11">{t("join")}</Button>
            </div>
          </div>
        </section>

        {homePos === "middle" && <AdSenseSlot slot="home" />}

        {recent.length > 0 && (
          <section className="max-w-3xl mx-auto pb-6">
            <div className="surface p-5">
              <h3 className="text-xs uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> {t("myChannels")}
              </h3>
              <div className="space-y-1.5">
                {recent.map((r) => (
                  <div key={r.code + r.at} className="flex items-center justify-between text-sm py-1.5 border-b border-border/60 last:border-0">
                    <div className="flex items-center gap-3">
                      <span className="font-mono tracking-widest">{r.code}</span>
                      <span className="text-[10px] uppercase tracking-widest text-muted-foreground">{r.role}</span>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => nav({ to: "/channel/$code", params: { code: r.code } })}>{t("resumeChannel")}</Button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="grid md:grid-cols-3 gap-px bg-border rounded-lg overflow-hidden border border-border my-16">
          {[
            { icon: Cable, title: t("p2pTitle"), desc: t("p2pDesc") },
            { icon: Lock, title: t("privacyTitle"), desc: t("privacyDesc") },
            { icon: Zap, title: t("speedTitle"), desc: t("speedDesc") },
          ].map((f, i) => (
            <div key={i} className="bg-card p-6">
              <f.icon className="w-5 h-5 text-foreground mb-3" />
              <h3 className="font-semibold mb-1">{f.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </section>

        {homePos === "bottom" && <AdSenseSlot slot="home" />}

        <footer className="border-t border-border py-6 mt-8 text-xs text-muted-foreground flex items-center justify-between">
          <span>© {new Date().getFullYear()} {t("appName")}</span>
          <Link to="/auth" className="hover:text-foreground transition">{t("admin")}</Link>
        </footer>
      </main>
    </div>
  );
}