// Privacy-safe website measurement for the festival page, feeding "Website
// visits" in the Growth Command Center. It stores no cookies and no personal
// data: a random id per page load, the path (no query string), a device class,
// the referring site's host, UTM tags, which sections were seen and which
// buttons were clicked. It is skipped when the browser sends Do Not Track or
// Global Privacy Control. Events go to the track_site_event database function,
// the only thing anonymous visitors are allowed to call.
import { useEffect } from "react";

type EventType = "page_view" | "section_view" | "cta_click";

const TAG = /^[A-Za-z0-9._-]{1,80}$/;

function endpoint() {
  const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
  return url && key
    ? { url: `${url.replace(/\/+$/, "")}/rest/v1/rpc/track_site_event`, key }
    : null;
}

function optedOut(): boolean {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  return n.globalPrivacyControl === true || n.doNotTrack === "1" || n.msDoNotTrack === "1";
}

// One id and one set of sent events per page load, so a remount (React dev
// mode mounts effects twice) never counts a visit or section twice.
let pageLoadId: string | null = null;
const sent = new Set<string>();

export function useSiteTracking() {
  useEffect(() => {
    const target = endpoint();
    if (!target || optedOut() || typeof crypto?.randomUUID !== "function") return;

    pageLoadId ??= crypto.randomUUID();
    const loadId = pageLoadId;
    const width = window.innerWidth;
    const device = width < 768 ? "mobile" : width < 1024 ? "tablet" : "desktop";
    const path = /^\/[A-Za-z0-9/_-]{0,199}$/.test(location.pathname) ? location.pathname : "/";
    const params = new URLSearchParams(location.search);
    const tag = (k: string) => {
      const v = params.get(k);
      return v && TAG.test(v) ? v : null;
    };
    let referrerHost: string | null = null;
    try {
      const host = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : "";
      if (host && host !== location.hostname && /^[a-z0-9.-]{1,120}$/.test(host))
        referrerHost = host;
    } catch {
      referrerHost = null;
    }

    const send = (type: EventType, section: string | null = null, label: string | null = null) => {
      const body = {
        _event_type: type,
        _page_load_id: loadId,
        _path: path,
        _device_class: device,
        _section: section,
        _label: label,
        _referrer_host: type === "page_view" ? referrerHost : null,
        _utm_source: type === "page_view" ? tag("utm_source") : null,
        _utm_medium: type === "page_view" ? tag("utm_medium") : null,
        _utm_campaign: type === "page_view" ? tag("utm_campaign") : null,
      };
      fetch(target.url, {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "application/json", apikey: target.key },
        body: JSON.stringify(body),
      }).catch(() => {});
    };

    if (!sent.has("page_view")) {
      sent.add("page_view");
      send("page_view");
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as HTMLElement).id;
          if (e.isIntersecting && /^[a-z0-9-]{1,40}$/.test(id) && !sent.has(`section:${id}`)) {
            sent.add(`section:${id}`);
            send("section_view", id);
            observer.unobserve(e.target);
          }
        }
      },
      { threshold: 0.35 },
    );
    document.querySelectorAll(".festival section[id]").forEach((el) => observer.observe(el));

    const onClick = (ev: MouseEvent) => {
      const el = (ev.target as HTMLElement | null)?.closest?.("a, button");
      if (!el || !el.closest(".festival")) return;
      const raw = (el.getAttribute("aria-label") || el.textContent || "")
        .replace(/\s+/g, " ")
        .trim();
      if (!raw) return;
      const section =
        el.closest("section[id]")?.id ??
        (el.closest("header") ? "header" : el.closest("footer") ? "footer" : null);
      send(
        "cta_click",
        section && /^[a-z0-9-]{1,40}$/.test(section) ? section : null,
        raw.slice(0, 80),
      );
    };
    document.addEventListener("click", onClick, { capture: true });

    return () => {
      observer.disconnect();
      document.removeEventListener("click", onClick, { capture: true });
    };
  }, []);
}
