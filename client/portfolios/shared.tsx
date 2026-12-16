// Shared by the self-contained templates (NeonTerminal, MonoFullstack, PixelStudio).
// These templates carry their own scoped CSS and inline SVG, so the exact same component is used
// for the live preview and for the downloadable index.html (see exportTemplateHtml).
import type { ComponentType, MouseEvent } from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"

export interface PortfolioData {
  name: string
  username: string
  avatarUrl: string
  bio: string
  location: string
  email: string
  linkedinUrl?: string
  targetRole: string
  skills: string[]
  repos: Array<{
    name: string
    description: string
    language: string
    stars: number
    forks: number
    url: string
    detectedTools: string[]
  }>
  experiences: Array<{ role: string; company: string; period: string; desc: string }>
}

export interface TemplateProps {
  data: PortfolioData
}

// ---------------------------------------------------------------- data helpers

/** "software-engineer" (onboarding slug) -> "Software Engineer"; anything already written out is kept. */
export function humanizeRole(role?: string): string {
  const r = (role || "").trim()
  if (!r) return "Software Engineer"
  return /^[a-z0-9]+([-_][a-z0-9]+)*$/.test(r)
    ? r.split(/[-_]/).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ")
    : r
}

/** Only http(s) links are allowed through; "github.com/x" gets a scheme. */
export function safeUrl(url?: string): string | undefined {
  const u = (url || "").trim()
  if (!u) return undefined
  if (/^https?:\/\//i.test(u)) return u
  return /^[\w-]+(\.[\w-]+)+(\/|$)/.test(u) ? `https://${u}` : undefined
}

export const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many)

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

/** Full years between the earliest and latest date in the job periods ("Jun 2023", "2023-06", "2023"), or null. */
export function yearsOfExperience(experiences: PortfolioData["experiences"]): number | null {
  const now = new Date()
  const months: number[] = []
  for (const e of experiences) {
    const re = /(?:\b([a-z]{3})[a-z]*\.?,?\s+)?\b((?:19|20)\d{2})(?:-(\d{2}))?\b/gi
    for (const m of Array.from(e.period.matchAll(re))) {
      const month = m[3] ? Number(m[3]) - 1 : Math.max(0, MONTHS.indexOf((m[1] || "").toLowerCase()))
      months.push(Number(m[2]) * 12 + month)
    }
    if (/present|current|now/i.test(e.period)) months.push(now.getFullYear() * 12 + now.getMonth())
  }
  if (months.length < 2) return null
  return Math.floor((Math.max(...months) - Math.min(...months)) / 12) || null
}

const GROUPS: Array<{ title: string; match: RegExp }> = [
  { title: "Mobile", match: /react native|flutter|android|ios|swift|kotlin|dart/i },
  { title: "Styles & UI", match: /css|sass|scss|less|tailwind|bootstrap|material|figma|styled|ui\b|ux\b|design/i },
  { title: "Front-end", match: /react|next|vue|nuxt|angular|svelte|redux|html|javascript|typescript|jquery|webpack|vite|three\.?js/i },
  { title: "Data & AI", match: /pandas|numpy|torch|tensorflow|scikit|machine|deep learning|nlp|llm|\bai\b|\bml\b|data|spark|tableau|power ?bi|statistic/i },
  { title: "Databases", match: /sql|mongo|redis|postgres|firebase|supabase|prisma|dynamo|cassandra|elastic/i },
  { title: "DevOps & Cloud", match: /docker|kubernetes|k8s|aws|azure|gcp|cloud|terraform|jenkins|ci\/?cd|linux|nginx|github actions|bash/i },
  { title: "Back-end", match: /node|express|nest|python|django|flask|fastapi|java\b|spring|golang|\bgo\b|rust|php|laravel|ruby|rails|\.net|c#|graphql|grpc|rest|api|kafka|microservice/i },
]

export interface SkillGroup {
  title: string
  skills: string[]
}

/** Buckets a flat skill list into readable groups; anything unrecognised goes to "Tools". Biggest first. */
export function groupSkills(skills: string[]): SkillGroup[] {
  const out = new Map<string, string[]>()
  for (const s of Array.from(new Set(skills.map((x) => x.trim()).filter(Boolean)))) {
    const title = GROUPS.find((g) => g.match.test(s))?.title || "Tools"
    out.set(title, [...(out.get(title) || []), s])
  }
  return Array.from(out, ([title, list]) => ({ title, skills: list })).sort((a, b) => b.skills.length - a.skills.length)
}

/** Small deterministic PRNG so each project always gets the same generated artwork. */
export function seeded(text: string): () => number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

export const round = (n: number) => Math.round(n * 100) / 100

/** Splits a role over two lines for oversized headlines. */
export function splitRole(role: string): [string, string] {
  const words = role.split(/\s+/)
  if (words.length < 2) return [role, ""]
  const mid = Math.ceil(words.length / 2)
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")]
}

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "ME"

/** The person's own picture, or a neutral tile with their initials. Never somebody else's photo. */
export const avatarOf = (data?: { avatarUrl?: string; name?: string }) =>
  data?.avatarUrl || `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#334155"/><text x="50" y="52" fill="#f8fafc" font-family="sans-serif" font-size="38" text-anchor="middle" dominant-baseline="middle">${initials((data?.name || "").replace(/[<>&"']/g, ""))}</text></svg>`)}`

// ---------------------------------------------------------------- carousel (works in React and in the export)

/** Put on a [data-dir="1|-1"] button inside a [data-carousel] that contains a [data-track]. */
export function scrollCarousel(e: MouseEvent<HTMLButtonElement>) {
  const track = e.currentTarget.closest("[data-carousel]")?.querySelector<HTMLElement>("[data-track]")
  if (!track) return
  const step = (track.firstElementChild as HTMLElement | null)?.offsetWidth || track.clientWidth
  track.scrollBy({ left: Number(e.currentTarget.dataset.dir) * step, behavior: "smooth" })
}

// Same behaviour without React, inlined into the downloaded file.
const EXPORT_SCRIPT = `document.addEventListener("click",function(e){var b=e.target.closest("[data-dir]");if(!b)return;var t=b.closest("[data-carousel]").querySelector("[data-track]");var s=t.firstElementChild?t.firstElementChild.offsetWidth:t.clientWidth;t.scrollBy({left:Number(b.dataset.dir)*s,behavior:"smooth"})});`

// ---------------------------------------------------------------- photo

/** Profile photo over the person's initials, so a missing or broken image still looks intentional. */
export function Photo({ data, className }: { data: PortfolioData; className: string }) {
  // The gallery's default avatar is a stock photo of someone else; initials are the honest fallback.
  const src = /images\.unsplash\.com/.test(data.avatarUrl || "") ? "" : data.avatarUrl
  return (
    <div className={className} style={{ position: "relative", overflow: "hidden", display: "grid", placeItems: "center", containerType: "inline-size" }}>
      <span aria-hidden="true" style={{ fontSize: "34cqw", fontWeight: 600, opacity: 0.35 }}>{initials(data.name)}</span>
      {src && (
        <img src={src} alt={data.name} onError={(e) => { e.currentTarget.style.display = "none" }} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
      )}
    </div>
  )
}

// ---------------------------------------------------------------- icons

const PATHS = {
  arrow: "M5 12h14M13 6l6 6-6 6",
  arrowLeft: "M19 12H5M11 6l-6 6 6 6",
  arrowUpRight: "M7 17 17 7M8 7h9v9",
  arrowUp: "M12 19V5M6 11l6-6 6 6",
  mail: "M3 6h18v12H3zM3 7l9 6 9-6",
  pin: "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14",
  terminal: "M5 7l5 5-5 5M12 18h7",
  layers: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
  screen: "M3 5h18v11H3zM9 20h6M12 16v4",
  server: "M4 4h16v7H4zM4 13h16v7H4zM8 7.5h.01M8 16.5h.01",
  database: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  cloud: "M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 11.1 3.5 3.5 0 0 0 7 18z",
  phone: "M7 3h10v18H7zM11 18h2",
  chart: "M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6",
  brush: "M4 20c3 0 4-1 4-3a2.5 2.5 0 1 1 3 2.5C9.8 20.500 7 21 4 20zM11 14l8.500-9.500a1.500 1.500 0 0 1 2 2L12.500 15.500",
  github:
    "M9 19c-4.300 1.400-4.300-2.500-6-3m12 5v-3.500c0-1 .1-1.400-.5-2 2.800-.3 5.500-1.400 5.500-6a4.600 4.600 0 0 0-1.300-3.200 4.200 4.200 0 0 0-.1-3.200s-1.100-.3-3.500 1.300a12.300 12.300 0 0 0-6.200 0C6.500 2.800 5.400 3.100 5.400 3.100a4.200 4.200 0 0 0-.1 3.200A4.600 4.600 0 0 0 4 9.500c0 4.600 2.700 5.700 5.500 6-.6.6-.6 1.200-.5 2V21",
  linkedin: "M4 9h3.500v11H4zM5.700 4v.01M11 20V9M11 13.500c0-5 7-5.500 7-.5v7",
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

export const groupIcon = (title: string): IconName =>
  ((
    {
      "Front-end": "screen",
      "Back-end": "server",
      Databases: "database",
      "DevOps & Cloud": "cloud",
      "Styles & UI": "brush",
      "Data & AI": "chart",
      Mobile: "phone",
    } as Record<string, IconName>
  )[title] || "code")

// ---------------------------------------------------------------- export

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)

/** Renders a template once, off-screen, and wraps the markup in a standalone HTML document. */
export function exportTemplateHtml(Template: ComponentType<TemplateProps>, data: PortfolioData): string {
  const host = document.createElement("div")
  const root = createRoot(host)
  flushSync(() => root.render(<Template data={data} />))
  const markup = host.innerHTML
  root.unmount()
  const title = `${data.name || "Portfolio"} - ${humanizeRole(data.targetRole)}`
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml((data.bio || title).slice(0, 160))}">
<script>addEventListener("error",function(e){if(e.target.tagName==="IMG")e.target.style.display="none"},true)</script>
<style>html{scroll-behavior:smooth}body{margin:0;background:#0b0b0b}</style>
</head>
<body>
${markup}
<script>${EXPORT_SCRIPT}</script>
</body>
</html>`
}
