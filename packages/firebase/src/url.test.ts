import { describe, expect, it } from "vitest";

import { canonicalizeBookmarkUrl, normalizeBookmarkUrl } from "./url";

describe("normalizeBookmarkUrl", () => {
  it("removes hash fragments", () => {
    expect(normalizeBookmarkUrl("https://example.com/article#section")).toBe(
      "https://example.com/article",
    );
  });

  it("removes trailing slash on non-root paths", () => {
    expect(normalizeBookmarkUrl("https://example.com/docs/")).toBe(
      "https://example.com/docs",
    );
  });
});

describe("canonicalizeBookmarkUrl", () => {
  it("matches http/https, www/m prefixes, trailing slashes, and tracking params", () => {
    expect(
      canonicalizeBookmarkUrl(
        "https://www.example.com/post/?utm_source=twitter&fbclid=123#top",
      ),
    ).toBe(canonicalizeBookmarkUrl("http://example.com/post"));
  });

  it("canonicalizes YouTube watch, youtu.be, and shorts links to the same key", () => {
    const watch = canonicalizeBookmarkUrl(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s&si=abc",
    );
    const shortLink = canonicalizeBookmarkUrl(
      "https://youtu.be/dQw4w9WgXcQ?si=xyz",
    );
    const mobile = canonicalizeBookmarkUrl(
      "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
    );
    expect(watch).toBe("youtube.com/watch?v=dQw4w9WgXcQ");
    expect(shortLink).toBe(watch);
    expect(mobile).toBe(watch);
  });
});
