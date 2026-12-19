const TRACKING_QUERY_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "fbclid",
  "gclid",
  "dclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
  "igshid",
  "igsh",
  "si",
  "s",
  "t",
  "ref",
  "ref_src",
  "ref_url",
  "feature",
  "ab_channel",
  "pp",
  "hl",
]);

export function normalizeBookmarkUrl(url: string): string {
  try {
    const normalized = new URL(url);
    normalized.hash = "";
    if (normalized.pathname.endsWith("/") && normalized.pathname.length > 1) {
      normalized.pathname = normalized.pathname.slice(0, -1);
    }
    return normalized.toString();
  } catch {
    return url.trim();
  }
}

export function canonicalizeBookmarkUrl(url: string): string {
  try {
    const parsed = new URL(url);
    let host = parsed.hostname
      .toLowerCase()
      .replace(/^www\./, "")
      .replace(/^m\./, "")
      .replace(/^mobile\./, "");

    if (host === "twitter.com") {
      host = "x.com";
    }

    if (host === "youtu.be") {
      const videoId = parsed.pathname.replace(/^\/+/, "").split("/")[0];
      if (videoId) {
        return `youtube.com/watch?v=${videoId}`;
      }
    }

    if (host === "youtube.com") {
      if (parsed.pathname === "/watch") {
        const videoId = parsed.searchParams.get("v");
        if (videoId) {
          return `youtube.com/watch?v=${videoId}`;
        }
      }
      if (parsed.pathname.startsWith("/shorts/")) {
        const videoId = parsed.pathname
          .replace(/^\/shorts\//, "")
          .split("/")[0];
        if (videoId) {
          return `youtube.com/watch?v=${videoId}`;
        }
      }
    }

    const filteredParams = Array.from(parsed.searchParams.entries())
      .filter(([key]) => !TRACKING_QUERY_PARAMS.has(key.toLowerCase()))
      .sort(([aKey, aVal], [bKey, bVal]) =>
        aKey === bKey ? aVal.localeCompare(bVal) : aKey.localeCompare(bKey),
      );

    const search = new URLSearchParams(filteredParams).toString();
    const pathname = parsed.pathname.replace(/\/+$/, "");

    return `${host}${pathname}${search ? `?${search}` : ""}`;
  } catch {
    return url.trim().toLowerCase();
  }
}
