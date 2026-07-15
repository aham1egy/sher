import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Cable, ArrowLeft, Shield } from "lucide-react";

export const Route = createFileRoute("/auth")({ component: AuthPage });

function AuthPage() {
  const { t } = useI18n();
  const { user, isAdmin } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user && isAdmin) nav({ to: "/admin" });
  }, [user, isAdmin, nav]);

  const signIn = async () => {
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    supabase.from("event_logs").insert({
      event_type: "login_attempt",
      status: error ? "failed" : "success",
      actor: email,
      detail: error?.message ?? null,
    }).then(() => {});
    if (error) return toast.error(error.message);
    toast.success("✓");
    nav({ to: "/admin" });
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-sm">
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-6">
          <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" /> {t("home")}
        </Link>
        <div className="surface p-7 space-y-5">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-6 h-6 rounded-md bg-foreground text-background inline-flex items-center justify-center">
                <Shield className="w-3.5 h-3.5" />
              </span>
              <span className="text-xs uppercase tracking-widest text-muted-foreground">{t("admin")}</span>
            </div>
            <h1 className="text-xl font-semibold tracking-tight">{t("signIn")}</h1>
            <p className="text-xs text-muted-foreground mt-1">{t("adminOnlyDesc")}</p>
          </div>
          <div className="space-y-3" onKeyDown={(e) => e.key === "Enter" && signIn()}>
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">{t("email")}</label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1.5 block">{t("password")}</label>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-10" />
            </div>
            <Button className="w-full h-10" onClick={signIn} disabled={loading}>{t("signIn")}</Button>
          </div>
        </div>
        <div className="flex items-center gap-2 mt-4 text-[11px] text-muted-foreground justify-center">
          <Cable className="w-3 h-3" /> {t("appName")}
        </div>
      </div>
    </div>
  );
}