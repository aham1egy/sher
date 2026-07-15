import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";

export function useAdSettings() {
  return useQuery({
    queryKey: ["admin_settings"],
    queryFn: async () => {
      const { data } = await supabase.rpc("get_public_ad_settings");
      const row = Array.isArray(data) ? data[0] : data;
      return row ?? null;
    },
    staleTime: 60_000,
  });
}

export function AdSenseSlot({ slot }: { slot: "home" | "channel" }) {
  const { data } = useAdSettings();
  const client = data?.adsense_client?.trim();
  const slotId = slot === "home" ? data?.adsense_slot_home?.trim() : data?.adsense_slot_channel?.trim();
  const show = slot === "home" ? (data?.adsense_show_home ?? true) : (data?.adsense_show_channel ?? true);
  const enabled = data?.adsense_enabled && show && client && slotId;

  useEffect(() => {
    if (!enabled) return;
    const id = "adsbygoogle-js";
    if (!document.getElementById(id)) {
      const s = document.createElement("script");
      s.id = id;
      s.async = true;
      s.crossOrigin = "anonymous";
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`;
      document.head.appendChild(s);
    }
    try {
      // @ts-expect-error adsense global
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {}
  }, [enabled, client, slotId]);

  if (!enabled) return null;
  return (
    <div className="w-full my-6 flex justify-center">
      <ins
        className="adsbygoogle"
        style={{ display: "block", width: "100%", maxWidth: 728, height: 90 }}
        data-ad-client={client}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
}