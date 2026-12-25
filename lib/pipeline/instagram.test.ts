import { describe, expect, it, vi } from "vitest";
import {
  businessDiscoveryUrl,
  classifyGraphError,
  fetchBusinessDiscovery,
  instagramConfig,
  INSTAGRAM_DISABLED_MESSAGE,
  INSTAGRAM_MISSING_KEYS_MESSAGE,
  normalizeInstagramHandle,
  postImageUrls,
  postsHash,
  postsToPages,
  redactToken,
  type FetchLike,
} from "./instagram";

const NOW = new Date("2026-12-24T20:00:00Z");
const config = { enabled: true as const, userId: "17841400000000000", accessToken: "test-token-not-real" };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("instagramConfig", () => {
  it("is off unless INSTAGRAM_ENABLED is exactly true", () => {
    expect(instagramConfig({})).toEqual({ enabled: false, reason: INSTAGRAM_DISABLED_MESSAGE });
    expect(instagramConfig({ INSTAGRAM_ENABLED: "false", IG_USER_ID: "1", IG_ACCESS_TOKEN: "x" }).enabled).toBe(false);
    expect(instagramConfig({ INSTAGRAM_ENABLED: "1", IG_USER_ID: "1", IG_ACCESS_TOKEN: "x" }).enabled).toBe(false);
  });

  it("skips cleanly when enabled but keys are missing", () => {
    expect(instagramConfig({ INSTAGRAM_ENABLED: "true" })).toEqual({
      enabled: false,
      reason: INSTAGRAM_MISSING_KEYS_MESSAGE,
    });
    expect(instagramConfig({ INSTAGRAM_ENABLED: "true", IG_USER_ID: "1" }).enabled).toBe(false);
  });

  it("is on with the flag and both keys", () => {
    expect(instagramConfig({ INSTAGRAM_ENABLED: " TRUE ", IG_USER_ID: " 123 ", IG_ACCESS_TOKEN: "tok" })).toEqual({
      enabled: true,
      userId: "123",
      accessToken: "tok",
    });
  });
});

describe("normalizeInstagramHandle", () => {
  it("strips @, URLs and casing", () => {
    expect(normalizeInstagramHandle("@BruinConsulting")).toBe("bruinconsulting");
    expect(normalizeInstagramHandle("  bruinconsulting ")).toBe("bruinconsulting");
    expect(normalizeInstagramHandle("https://www.instagram.com/bruinconsulting/")).toBe("bruinconsulting");
    expect(normalizeInstagramHandle("http://instagram.com/Bruin.Consulting_1?hl=en")).toBe("bruin.consulting_1");
    expect(normalizeInstagramHandle("instagram.com/uclabrea")).toBe("uclabrea");
  });

  it("rejects empty or invalid handles", () => {
    expect(normalizeInstagramHandle(null)).toBeNull();
    expect(normalizeInstagramHandle("")).toBeNull();
    expect(normalizeInstagramHandle("not a handle")).toBeNull();
    expect(normalizeInstagramHandle("https://example.com/club")).toBeNull();
    expect(normalizeInstagramHandle("a".repeat(31))).toBeNull();
  });
});

describe("classifyGraphError", () => {
  it("treats personal, private or missing accounts as unavailable", () => {
    expect(classifyGraphError({ code: 110, error_subcode: 2207013, message: "Invalid user id" })).toBe("unavailable");
    expect(classifyGraphError({ code: 100, error_subcode: 2207013 })).toBe("unavailable");
    expect(classifyGraphError({ code: 10, error_subcode: 2207013 })).toBe("unavailable");
  });

  it("treats our token problems as auth and rate limits as failures", () => {
    expect(classifyGraphError({ code: 190, message: "Error validating access token" })).toBe("auth");
    expect(classifyGraphError({ code: 10, message: "permission" })).toBe("auth");
    expect(classifyGraphError({ code: 4, message: "rate limit" })).toBe("failed");
  });
});

describe("fetchBusinessDiscovery", () => {
  it("calls the official Business Discovery endpoint and returns recent posts", async () => {
    const fetchMock = vi.fn<FetchLike>(async () =>
      jsonResponse({
        business_discovery: {
          username: "bruinconsulting",
          media: {
            data: [
              {
                id: "1",
                caption: "Winter info session Jan 12",
                timestamp: "2026-12-20T18:00:00+0000",
                media_type: "IMAGE",
                media_url: "https://scontent.cdninstagram.com/a.jpg",
                permalink: "https://www.instagram.com/p/AAA/",
              },
              {
                id: "2",
                caption: "Carousel",
                timestamp: "2026-12-10T18:00:00+0000",
                media_type: "CAROUSEL_ALBUM",
                permalink: "https://www.instagram.com/p/BBB/",
                children: {
                  data: [
                    { media_type: "IMAGE", media_url: "https://scontent.cdninstagram.com/b.jpg" },
                    { media_type: "VIDEO", thumbnail_url: "https://scontent.cdninstagram.com/c.jpg" },
                  ],
                },
              },
              {
                id: "3",
                caption: "Old post",
                timestamp: "2026-09-01T18:00:00+0000",
                media_type: "IMAGE",
                media_url: "https://scontent.cdninstagram.com/old.jpg",
                permalink: "https://www.instagram.com/p/CCC/",
              },
            ],
          },
        },
        id: config.userId,
      }),
    );

    const result = await fetchBusinessDiscovery("@BruinConsulting", config, { fetch: fetchMock, now: NOW });
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.posts.map((p) => p.id)).toEqual(["1", "2"]);
    expect(result.posts[1].imageUrls).toEqual([
      "https://scontent.cdninstagram.com/b.jpg",
      "https://scontent.cdninstagram.com/c.jpg",
    ]);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url.startsWith(`https://graph.facebook.com/`)).toBe(true);
    expect(url).toContain(`/${config.userId}?`);
    expect(decodeURIComponent(url)).toContain("business_discovery.username(bruinconsulting)");
    expect(url).not.toContain(config.accessToken);
    expect(url).not.toContain("instagram.com/");
    expect((init?.headers as Record<string, string>).authorization).toBe(`Bearer ${config.accessToken}`);
    expect(businessDiscoveryUrl(config.userId, "bruinconsulting")).toBe(url);
  });

  it("reports a personal or private account as unavailable instead of throwing", async () => {
    const fetchMock = vi.fn<FetchLike>(async () =>
      jsonResponse(
        {
          error: {
            message: "Invalid user id",
            type: "OAuthException",
            code: 110,
            error_subcode: 2207013,
          },
        },
        400,
      ),
    );
    const result = await fetchBusinessDiscovery("someclub", config, { fetch: fetchMock, now: NOW });
    expect(result.status).toBe("unavailable");
    if (result.status === "unavailable") expect(result.message).toContain("@someclub");
  });

  it("reports an expired token as an auth problem, without the token", async () => {
    const fetchMock = vi.fn<FetchLike>(async () =>
      jsonResponse({ error: { message: `Bad token ${config.accessToken}`, code: 190 } }, 400),
    );
    const result = await fetchBusinessDiscovery("someclub", config, { fetch: fetchMock, now: NOW });
    expect(result.status).toBe("auth");
    if (result.status === "auth") expect(result.message).not.toContain(config.accessToken);
  });

  it("reports network errors as failures and never calls the API for a bad handle", async () => {
    const failing = vi.fn<FetchLike>(async () => {
      throw new Error("timeout");
    });
    expect((await fetchBusinessDiscovery("someclub", config, { fetch: failing, now: NOW })).status).toBe("failed");

    const never = vi.fn<FetchLike>();
    expect((await fetchBusinessDiscovery("not a handle", config, { fetch: never, now: NOW })).status).toBe("unavailable");
    expect(never).not.toHaveBeenCalled();
  });
});

describe("posts as extraction input", () => {
  const posts = [
    {
      id: "1",
      caption: "Info session",
      timestamp: "2026-12-20T18:00:00+0000",
      permalink: "https://www.instagram.com/p/AAA/",
      mediaType: "IMAGE",
      imageUrls: ["https://cdn.example/a.jpg"],
    },
    {
      id: "2",
      caption: "",
      timestamp: null,
      permalink: null,
      mediaType: null,
      imageUrls: ["https://cdn.example/a.jpg", "https://cdn.example/b.jpg"],
    },
  ];

  it("makes one page per post, sourced from the post permalink", () => {
    const pages = postsToPages(posts, "club");
    expect(pages[0].url).toBe("https://www.instagram.com/p/AAA/");
    expect(pages[0].text).toContain("Posted 2026-12-20");
    expect(pages[0].text).toContain("Info session");
    expect(pages[1].url).toBe("https://www.instagram.com/club/");
    expect(pages[1].text).toContain("(no caption)");
  });

  it("collects unique flyer images up to the limit", () => {
    expect(postImageUrls(posts, 3)).toEqual(["https://cdn.example/a.jpg", "https://cdn.example/b.jpg"]);
    expect(postImageUrls(posts, 1)).toEqual(["https://cdn.example/a.jpg"]);
  });

  it("hashes posts so edits change the hash", () => {
    expect(postsHash(posts)).toBe(postsHash(posts.map((p) => ({ ...p }))));
    expect(postsHash(posts)).not.toBe(postsHash([{ ...posts[0], caption: "Changed" }, posts[1]]));
  });

  it("redacts tokens", () => {
    expect(redactToken("x secret y access_token=abc", "secret")).toBe("x [token removed] y access_token=[token removed]");
  });
});

// Per-club sync -----------------------------------------------------------

vi.mock("../extraction/extract", () => ({
  ExtractionError: class ExtractionError extends Error {},
  extractEvents: vi.fn(async () => ({ events: [], dropped: [], usage: { input: 5, output: 2 }, model: "test" })),
}));

import type { SupabaseClient } from "@supabase/supabase-js";
import { extractEvents } from "../extraction/extract";
import { processInstagramSource, type InstagramJob } from "./instagram-sync";

/** Records updates to sources; events lookups return nothing. */
function fakeDb() {
  const updates: { table: string; patch: Record<string, unknown>; id?: string }[] = [];
  const db = {
    from(table: string) {
      return {
        update(patch: Record<string, unknown>) {
          const entry = { table, patch, id: undefined as string | undefined };
          updates.push(entry);
          const chain = {
            eq(_col: string, id: string) {
              entry.id = id;
              return Promise.resolve({ error: null });
            },
            in() {
              return chain;
            },
            neq() {
              return chain;
            },
            gte() {
              return Promise.resolve({ error: null });
            },
          };
          return chain;
        },
        select() {
          const chain = {
            eq: () => chain,
            gte: () => chain,
            lte: () => Promise.resolve({ data: [], error: null }),
          };
          return chain;
        },
        insert: () => Promise.resolve({ error: null }),
      };
    },
  };
  return { db: db as unknown as SupabaseClient, updates };
}

const job = (n: number): InstagramJob => ({
  sourceId: `src-${n}`,
  clubId: `club-${n}`,
  clubName: `Club ${n}`,
  handle: `club${n}`,
  url: `https://www.instagram.com/club${n}/`,
  lastHash: null,
  consecutiveFailures: 0,
});

describe("processInstagramSource", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

  it("records a personal/private account as unavailable and keeps going", async () => {
    const { db, updates } = fakeDb();
    const fetchMock = vi.fn<FetchLike>(async (url) =>
      url.includes("club1")
        ? jsonResponse({ error: { message: "Invalid user id", code: 110, error_subcode: 2207013 } }, 400)
        : jsonResponse({
            business_discovery: {
              username: "club2",
              media: {
                data: [
                  {
                    id: "p1",
                    caption: "Applications due Jan 15",
                    timestamp: "2026-12-20T18:00:00+0000",
                    media_type: "IMAGE",
                    permalink: "https://www.instagram.com/p/XYZ/",
                  },
                ],
              },
            },
          }),
    );
    const opts = { db, dry: false, runId: "run", config, now: NOW, fetch: fetchMock };

    const first = await processInstagramSource(job(1), opts);
    const second = await processInstagramSource(job(2), opts);

    expect(first.result).toBe("unavailable");
    expect(first.stopInstagram).toBeUndefined();
    expect(updates[0]).toMatchObject({ table: "sources", id: "src-1", patch: { last_status: "unavailable", consecutive_failures: 0 } });
    expect(warn).toHaveBeenCalled();

    expect(second.result).toBe("extracted");
    expect(extractEvents).toHaveBeenCalledTimes(1);
    const input = vi.mocked(extractEvents).mock.calls[0][0];
    expect(input.pages[0].url).toBe("https://www.instagram.com/p/XYZ/");
    expect(updates.at(-1)).toMatchObject({ id: "src-2", patch: { last_status: "ok" } });
  });

  it("writes nothing in a dry run", async () => {
    const { db, updates } = fakeDb();
    const fetchMock = vi.fn<FetchLike>(async () =>
      jsonResponse({ error: { message: "Invalid user id", code: 110, error_subcode: 2207013 } }, 400),
    );
    const o = await processInstagramSource(job(3), { db, dry: true, runId: null, config, now: NOW, fetch: fetchMock });
    expect(o.result).toBe("unavailable");
    expect(updates).toHaveLength(0);
  });

  it("asks to stop Instagram when our token is bad, without marking the club checked", async () => {
    const { db, updates } = fakeDb();
    const fetchMock = vi.fn<FetchLike>(async () => jsonResponse({ error: { message: "expired", code: 190 } }, 400));
    const o = await processInstagramSource(job(4), { db, dry: false, runId: "run", config, now: NOW, fetch: fetchMock });
    expect(o.result).toBe("failed");
    expect(o.stopInstagram).toBe(true);
    expect(updates).toHaveLength(0);
  });
});
