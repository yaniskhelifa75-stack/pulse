// GitHub, through its official REST API only (github.com's robots.txt asks apps not to read its .atom feeds, and
// Pulse never downloads github.com pages). Without a key GitHub allows 60 calls an hour, and 10 searches a minute.
// An optional GITHUB_TOKEN in .env raises that (5,000 an hour); it isn't needed.
// - New repositories: one search per topic (mcp, claude-code, mcp-server), created in the last 14 days, 20+ stars,
//   most stars first. Kept for an hour.
// - awesome-claude-code's newest additions: the commits that changed its table of resources ("Add resource: X"),
//   plus the table itself (for each one's link and description). Two calls, kept for an hour.
// - Claude Code's releases, with the notes as plain text. One call, kept for an hour.
// - A repository's README (for the reader's "In brief"), kept for 6 hours. Asked for as HTML (GitHub renders the
//   Markdown itself, so badges, tables and code come out cleanly) and shown as plain text.
// When GitHub says the allowance is used up, Pulse stops asking until GitHub says it resets, and shows a note.

import { parseDocument, stripHeavy, toBlocks } from "../extract/dom";
import { cached } from "../cache";
import { BUILDER_SOURCES } from "../sources";
import type { ArticleBlock, NewsItem } from "../types";
import { keep } from "./keep";
import { TTL } from "./ttl";

const API = "https://api.github.com";

/** GitHub's free allowance is used up until `resetAt` (a time in milliseconds). */
export class GithubLimitError extends Error {
  constructor(public resetAt: number) {
    super("GitHub's free hourly limit is used up for now");
  }
}

type Resource = "core" | "search";
const blockedUntil: Record<Resource, number> = { core: 0, search: 0 };

async function gh(path: string, accept: string, resource: Resource): Promise<{ status: number; text: string }> {
  if (Date.now() < blockedUntil[resource]) throw new GithubLimitError(blockedUntil[resource]);
  const token = process.env.GITHUB_TOKEN?.trim();
  const res = await fetch(`${API}${path}`, {
    headers: {
      Accept: accept,
      "User-Agent": "Pulse/0.1 (personal dashboard)",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if ((res.status === 403 || res.status === 429) && (res.headers.get("x-ratelimit-remaining") === "0" || res.headers.get("retry-after"))) {
    void res.body?.cancel().catch(() => {});
    const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000;
    const retry = Number(res.headers.get("retry-after")) * 1000;
    blockedUntil[resource] = Number.isFinite(reset) && reset > Date.now() ? reset : Date.now() + (Number.isFinite(retry) && retry > 0 ? retry : 60_000);
    console.warn(`[Pulse] GitHub's ${resource} allowance is used up until ${new Date(blockedUntil[resource]).toISOString()}.`);
    throw new GithubLimitError(blockedUntil[resource]);
  }
  return { status: res.status, text: await res.text() };
}

async function ghJson<T>(path: string, resource: Resource = "core", accept = "application/vnd.github+json"): Promise<T> {
  const { status, text } = await gh(path, accept, resource);
  if (status !== 200) throw new Error(`GitHub answered ${status}`);
  return JSON.parse(text) as T;
}

function clip(s: string | null | undefined, max = 200): string | undefined {
  const t = s?.replace(/\s+/g, " ").trim();
  if (!t) return undefined;
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** "https://github.com/owner/name" (optionally with a trailing "/" or "#readme") -> "owner/name". */
export function repoFromUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.hostname.replace(/^www\./, "") !== "github.com") return null;
    const m = u.pathname.match(/^\/([\w.-]+)\/([\w.-]+?)(\.git)?\/?$/);
    if (!m || ["orgs", "topics", "sponsors", "settings", "marketplace", "features", "collections"].includes(m[1])) return null;
    return `${m[1]}/${m[2]}`;
  } catch {
    return null;
  }
}

// ---------- new repositories ----------

interface Repo {
  full_name: string;
  html_url: string;
  description: string | null;
  stargazers_count: number;
  language: string | null;
  created_at: string;
  topics?: string[];
  fork: boolean;
  archived: boolean;
}

function repoItem(r: Repo): NewsItem {
  return {
    id: `gh-${r.full_name}`,
    title: r.full_name,
    link: r.html_url,
    source: "GitHub",
    section: "ai",
    publishedAt: r.created_at,
    summary: clip(r.description),
    kind: "repo",
    repo: { fullName: r.full_name, stars: r.stargazers_count, language: r.language ?? undefined, createdAt: r.created_at, topics: (r.topics ?? []).slice(0, 6) },
    links: [{ label: "Open on GitHub", url: r.html_url }],
  };
}

/** New repositories with any of the topics, most stars first (no forks or archived ones). */
export async function newRepos(max = 12): Promise<{ items: NewsItem[]; stale: boolean }> {
  const { topics, days, minStars } = BUILDER_SOURCES.github;
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const byName = new Map<string, Repo>();
  let stale = false;
  let lastError: unknown = null;
  for (const topic of topics) {
    try {
      const q = `topic:${topic} created:>${since} stars:>${minStars}`;
      const found = await keep(`gh:search:${topic}:${since}`, TTL.github, () =>
        ghJson<{ items?: Repo[] }>(`/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=30`, "search").then((d) => d.items ?? []),
      );
      stale ||= found.stale;
      for (const r of found.value) if (!r.fork && !r.archived && !byName.has(r.full_name)) byName.set(r.full_name, r);
    } catch (err) {
      lastError = err;
    }
  }
  if (byName.size === 0 && lastError) throw lastError;
  const items = [...byName.values()].sort((a, b) => b.stargazers_count - a.stargazers_count).slice(0, max).map(repoItem);
  return { items, stale };
}

// ---------- awesome-claude-code's newest additions ----------

/** A small CSV reader (quotes, "" inside quotes, and line breaks inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

interface Commit {
  html_url: string;
  commit: { message: string; author?: { date?: string } };
}

export async function awesomeAdditions(max = 10): Promise<{ items: NewsItem[]; stale: boolean }> {
  const { repo, csv } = BUILDER_SOURCES.skills;
  const commits = await keep(`gh:commits:${repo}:${csv}`, TTL.github, () =>
    ghJson<Commit[]>(`/repos/${repo}/commits?path=${encodeURIComponent(csv)}&per_page=40`),
  );
  // The table gives each resource's link and description. If it can't be read, the items link to the change instead.
  const table = new Map<string, Record<string, string>>();
  try {
    const raw = await keep(`gh:csv:${repo}:${csv}`, TTL.github, async () => {
      const { status, text } = await gh(`/repos/${repo}/contents/${encodeURIComponent(csv)}`, "application/vnd.github.raw", "core");
      if (status !== 200) throw new Error(`GitHub answered ${status}`);
      return text;
    });
    const [head, ...rows] = parseCsv(raw.value);
    for (const r of rows) {
      const rec = Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()]));
      if (rec["Display Name"]) table.set(rec["Display Name"].toLowerCase(), rec);
    }
  } catch {
    // keep going without links and descriptions
  }
  const items: NewsItem[] = [];
  for (const c of commits.value) {
    const m = c.commit.message.match(/^Add resource:\s*(.+?)\s*\(#(\d+)\)/);
    if (!m) continue;
    const name = m[1];
    const rec = table.get(name.toLowerCase());
    const category = c.commit.message.match(/^Category:\s*(.+)$/m)?.[1]?.trim() ?? rec?.Category;
    const author = c.commit.message.match(/^Author:\s*(.+)$/m)?.[1]?.trim() ?? rec?.["Author Name"];
    let link = c.html_url;
    try {
      const u = new URL(rec?.Link ?? "");
      if (u.protocol === "https:") link = u.toString();
    } catch {
      // no usable link: point at the change on GitHub
    }
    const repoName = repoFromUrl(link);
    items.push({
      id: `acc-${c.html_url}`,
      title: name,
      link,
      source: "awesome-claude-code",
      section: "ai",
      publishedAt: c.commit.author?.date ?? null,
      // Descriptions sometimes hold Markdown links ("Agent [Skill](https://...)"): keep just the words.
      summary: clip(rec?.Description?.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, "$1"), 220) ?? (author ? `By ${author}` : undefined),
      tag: category,
      ...(repoName ? { kind: "repo" as const, repo: { fullName: repoName } } : {}),
      links: [
        ...(link !== c.html_url ? [{ label: repoName ? "Open on GitHub" : "Open the resource", url: link }] : []),
        { label: "See the change on the list", url: c.html_url },
      ],
    });
    if (items.length >= max) break;
  }
  return { items, stale: commits.stale };
}

// ---------- releases ----------

interface Release {
  tag_name: string;
  name: string | null;
  html_url: string;
  published_at: string | null;
  body_html?: string;
  draft: boolean;
  prerelease: boolean;
}

/** Blocks as plain text: paragraphs apart, list items one per line starting "• ", headings starting "## ". */
export function blocksToText(blocks: ArticleBlock[]): string {
  let out = "";
  blocks.forEach((b, i) => {
    const line = b.kind === "li" ? `• ${b.text}` : b.kind === "h" ? `## ${b.text}` : b.text;
    if (i > 0) out += b.kind === "li" && blocks[i - 1].kind === "li" ? "\n" : "\n\n";
    out += line;
  });
  return out;
}

export async function releases(max = 6): Promise<{ items: NewsItem[]; stale: boolean }> {
  const { repo, name } = BUILDER_SOURCES.releases;
  const { value, stale } = await keep(`gh:releases:${repo}`, TTL.github, async () => {
    const list = await ghJson<Release[]>(`/repos/${repo}/releases?per_page=10`, "core", "application/vnd.github.html+json");
    return list
      .filter((r) => !r.draft)
      .map((r): NewsItem => {
        const blocks = r.body_html ? toBlocks(parseDocument(stripHeavy(r.body_html)).body).filter((b) => !/^what'?s changed$/i.test(b.text)) : [];
        const first = blocks.find((b) => b.kind === "li" || b.kind === "p")?.text;
        const count = blocks.filter((b) => b.kind === "li").length;
        return {
          id: `rel-${repo}-${r.tag_name}`,
          title: `Claude Code ${r.name || r.tag_name}`,
          link: r.html_url,
          source: name,
          section: "ai",
          publishedAt: r.published_at,
          summary: count > 1 ? `${count} changes · ${clip(first, 160)}` : clip(first),
          kind: "release",
          body: blocks.length ? blocksToText(blocks) : undefined,
          tag: r.prerelease ? "Pre-release" : undefined,
          links: [{ label: "Open on GitHub", url: r.html_url }],
        };
      });
  });
  return { items: value.slice(0, max), stale };
}

// ---------- a repository's README ----------

/** A repository's README as HTML (GitHub renders the Markdown), or null when it has none. Throws GithubLimitError. */
export function readme(fullName: string): Promise<string | null> {
  return cached(`gh:readme:${fullName.toLowerCase()}`, TTL.githubReadme, async () => {
    const { status, text } = await gh(`/repos/${fullName}/readme`, "application/vnd.github.html", "core");
    if (status === 404) return null;
    if (status !== 200) throw new Error(`GitHub answered ${status}`);
    return text.length > 600_000 ? text.slice(0, 600_000) : text;
  });
}
