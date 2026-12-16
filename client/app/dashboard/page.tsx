"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { ArrowRight, Award, BriefcaseBusiness, ChevronRight, FileText, RefreshCw, Sparkles, Target, TrendingUp, Zap } from "lucide-react"
import { DynamicNavbar } from "@/components/dynamic-navbar"
import { ProtectedRoute } from "@/components/protected-route"
import { useAuth } from "@/lib/auth-context"
import { getCareerRecommendations, getDashboardData, getSkills, type CareerRecommendation, type DashboardData, type Skill } from "@/lib/api"
import { humanizeRole } from "@/portfolios/shared"
import "./dashboard.css"

const readCache = <T,>(key: string): T | null => {
  try { return JSON.parse(localStorage.getItem(key) || "null") } catch { return null }
}
const writeCache = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage full or blocked: the page works without it */ }
}

const FIRST_STEPS = [
  { text: "Build or upload your resume", href: "/resume-builder" },
  { text: "Practise a mock interview", href: "/interview" },
  { text: "Look at jobs that match your profile", href: "/linkedin-jobs" },
]

function linkFor(action: string) {
  const text = action.toLowerCase()
  if (/resume|\bcv\b/.test(text)) return "/resume-builder"
  if (/portfolio|github/.test(text)) return "/portfolio-templates"
  if (/interview/.test(text)) return "/interview"
  if (/system design/.test(text)) return "/system-design"
  if (/coding|dsa|algorithm|leetcode/.test(text)) return "/coding-practice"
  if (/\bjobs?\b|apply|opportunit/.test(text)) return "/linkedin-jobs"
  return "/ai-planner"
}

const card = "rounded-3xl border border-[#e8e1da] bg-white p-7 sm:p-9 shadow-2xs"
const label = "text-xs font-semibold uppercase tracking-wider text-[#6f6861]"

function Heading({ icon: Icon, title, text }: { icon: typeof Zap; title: string; text: string }) {
  return (
    <div>
      <h2 className="flex items-center gap-2.5 text-base font-semibold text-[#171716]">
        <span className="grid size-8 place-items-center rounded-xl bg-[#fff0eb] text-[#ef4a18]"><Icon className="size-4" /></span>
        {title}
      </h2>
      <p className="mt-1.5 text-sm text-[#6f6861]">{text}</p>
    </div>
  )
}

function Dashboard() {
  const { user } = useAuth()
  const [data, setData] = useState<DashboardData | null>(null)
  const [skills, setSkills] = useState<Skill[]>([])
  const [roles, setRoles] = useState<CareerRecommendation[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const loadDashboard = useCallback(async () => {
    const dashboard = await getDashboardData()
    if (dashboard.data?.profile_overview) {
      setData(dashboard.data)
      writeCache("niti_dashboard_cache", dashboard.data)
    }
    return dashboard
  }, [])

  const fetchData = useCallback(async () => {
    setLoading(true)
    const [dashboard, skillResult, career] = await Promise.all([loadDashboard(), getSkills(), getCareerRecommendations()])
    if (skillResult.data?.skills) {
      setSkills(skillResult.data.skills)
      writeCache("niti_skills_cache", skillResult.data.skills)
    }
    if (career.data) setRoles(career.data.recommendations)
    setError(!dashboard.data)
    setLoading(false)
  }, [loadDashboard])

  useEffect(() => {
    // Show the last known numbers at once, then refresh them.
    setData(readCache<DashboardData>("niti_dashboard_cache"))
    setSkills(readCache<Skill[]>("niti_skills_cache") || [])
    void fetchData()
  }, [fetchData])

  // The AI writes the goals after the first visit: ask again until they are there.
  useEffect(() => {
    if (loading || !data?.insights_pending) return
    const timer = setTimeout(() => void loadDashboard(), 6000)
    return () => clearTimeout(timer)
  }, [loading, data, loadDashboard])

  const overview = data?.profile_overview
  const career = data?.career_dashboard
  const name = (data?.user_name || user?.name || "").split(" ")[0] || "there"
  const score = overview?.resume_score ?? null
  const completeness = overview?.completeness_percentage ?? null
  const trajectory = career?.career_trajectory
  const goal = humanizeGoal(user?.career_goal_short || data?.quick_stats?.current_goal)
  const actions = career?.action_items?.length ? career.action_items.slice(0, 3).map((text) => ({ text, href: linkFor(text) })) : FIRST_STEPS
  const skillNames = [...new Map([...skills].sort((a, b) => (b.proficiency || 0) - (a.proficiency || 0)).map((s) => [s.skill_name.toLowerCase(), s.skill_name])).values()]
  const topRoles = (roles || []).filter((r) => r.match_score > 0).slice(0, 3)
  const stages = [
    { when: "Now", text: goal ? `Working towards ${goal}` : user?.proficiency_level ? `${user.proficiency_level[0].toUpperCase()}${user.proficiency_level.slice(1)} level` : "Set a career goal in your profile" },
    { when: "Next 6–12 months", text: trajectory?.short_term_goal },
    { when: "In 1–2 years", text: trajectory?.medium_term_goal },
  ]
  const waiting = loading && !data

  return (
    <div className="dashboard-theme min-h-screen bg-[#fcf9f5]">
      <DynamicNavbar />
      <main className="mx-auto max-w-[1440px] px-6 pb-20 pt-24 sm:px-8 lg:px-12 lg:pt-28">

        <section className="mb-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#6f6861]">
              <Sparkles className="size-4 text-[#ef4a18]" /> Your personal career space
            </p>
            <h1 className="text-4xl font-semibold leading-[.98] tracking-tight text-[#171716] sm:text-5xl lg:text-6xl">Welcome back, {name}.</h1>
            <p className="mt-3 text-base text-[#6e6862] sm:text-lg">Here’s where your next great opportunity starts.</p>
          </div>
          <button onClick={() => fetchData()} disabled={loading}
            className="inline-flex w-fit items-center gap-2.5 rounded-full bg-[#c93a0e] px-5 py-3 text-xs font-semibold text-white transition hover:bg-[#a92f0a] disabled:opacity-70">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> {loading ? "Refreshing…" : "Refresh"}
          </button>
        </section>

        {error && !loading && (
          <p role="alert" className="mb-8 rounded-2xl border border-[#f0c9bb] bg-[#fff0eb] px-5 py-4 text-sm text-[#7a2409]">
            {data ? "Your latest numbers could not be loaded, so you see the ones from your last visit." : "Your dashboard could not be loaded. Check your connection and press Refresh."}
          </p>
        )}

        <section className="grid gap-7 lg:grid-cols-[1.4fr_.9fr]">
          <div className="relative overflow-hidden rounded-3xl bg-[#181818] p-8 text-white shadow-md sm:p-10 lg:p-12">
            <div className="absolute -right-16 -top-16 size-80 rounded-full border-[32px] border-[#ef4a18]/90" />
            <div className="absolute -bottom-24 right-28 size-64 rounded-full bg-[#ff7348] opacity-35 blur-3xl" />
            <div className="relative z-10 flex h-full min-h-[340px] flex-col justify-between">
              <div>
                <span className="w-fit rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/90">A good place to start</span>
                <h2 className="mt-8 max-w-xl text-3xl font-semibold leading-[1.04] tracking-tight sm:text-4xl lg:text-5xl">Turn your profile into a role-ready story.</h2>
                <p className="mt-4 max-w-lg text-base leading-relaxed text-white/75">
                  {overview?.has_resume ? "Your resume is in. Tailor it to a job you want and check how well it matches." : "Add your resume once, and job matches, interviews and your portfolio will use it."}
                </p>
              </div>
              <Link href={overview?.has_resume ? "/match-analysis" : "/resume-builder"} className="mt-8 inline-flex w-fit items-center gap-2.5 rounded-full bg-white px-6 py-3 text-xs font-semibold text-[#171716] transition hover:bg-[#ffe9e1]">
                {overview?.has_resume ? "Match it to a job" : "Build my resume"} <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>

          <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-1">
            <div className="flex flex-col justify-between rounded-3xl border border-[#e8e1da] bg-white p-7 shadow-2xs sm:p-8">
              <div className="grid size-11 place-items-center rounded-2xl bg-[#fff0eb] text-[#ef4a18]"><FileText className="size-5" /></div>
              <div>
                <p className={`mt-6 ${label}`}>Resume score</p>
                <p className="mt-1 text-5xl font-bold tracking-tight text-[#171716] sm:text-6xl">
                  {waiting ? "…" : score ?? "–"}{score !== null && <span className="ml-1 text-xl font-normal text-[#6f6861]">/100</span>}
                </p>
                <p className="mt-2 text-sm text-[#6f6861]">
                  {score === null ? (overview?.has_resume ? "Not scored yet. Run the analysis on your profile page." : "Upload a resume to get a score.")
                    : score >= 75 ? "Applicant tracking systems should read it well." : "There is room to improve it for applicant tracking systems."}
                </p>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-3xl border border-[#e8e1da] bg-[#fff7f3] p-7 shadow-2xs sm:p-8">
              <div className="grid size-11 place-items-center rounded-2xl bg-[#ef4a18] text-white"><Target className="size-5" /></div>
              <div>
                <p className={`mt-6 ${label}`}>Profile completeness</p>
                <p className="mt-1 text-5xl font-bold tracking-tight text-[#171716] sm:text-6xl">
                  {waiting ? "…" : completeness ?? "–"}{completeness !== null && <span className="ml-1 text-xl font-normal text-[#6f6861]">%</span>}
                </p>
                <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-[#f0ddd4]">
                  <div className="h-full rounded-full bg-[#ef4a18] transition-all duration-500" style={{ width: `${Math.min(completeness ?? 0, 100)}%` }} />
                </div>
                {completeness !== null && completeness < 100 && <Link href="/profile" className="mt-3 inline-block text-sm font-semibold text-[#b5350c] hover:underline">Complete your profile</Link>}
              </div>
            </div>
          </div>
        </section>

        <section className={`mt-8 ${card}`}>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <Heading icon={TrendingUp} title="Where you are heading" text="Goals the AI wrote from your profile. Turn them into weekly tasks in the planner." />
            <Link href="/ai-planner" className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-[#e8e1da] bg-[#fcf9f5] px-4 py-2 text-xs font-semibold text-[#b5350c] transition hover:border-[#ef4a18]/30 hover:bg-[#fff0eb]">
              Open the AI Planner <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <ol className="mt-7 grid gap-6 md:grid-cols-3">
            {stages.map((stage, i) => (
              <li key={stage.when} className={`rounded-2xl border p-6 ${i === 0 ? "border-[#ef4a18]/40 bg-[#fff9f6]" : "border-[#eee8e2] bg-[#faf8f5]"}`}>
                <p className={label}>{stage.when}</p>
                <p className="mt-3 text-base font-semibold leading-snug text-[#171716]">{stage.text || (waiting ? "Loading…" : data?.insights_pending ? "Being written from your profile…" : "Could not be written right now. Try again in a few minutes.")}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-8 grid gap-7 lg:grid-cols-[1.25fr_.75fr]">
          <div className={card}>
            <Heading icon={Zap} title="Your next moves" text={career?.action_items?.length ? "Picked from your profile." : "Three useful first steps."} />
            <div className="mt-6 space-y-3">
              {actions.map((action, i) => (
                <Link href={action.href} key={action.text} className="group flex items-center gap-4 rounded-2xl border border-[#eee8e2] p-4 transition hover:border-[#ef4a18]/40 hover:bg-[#fffaf7]">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold ${i === 0 ? "bg-[#c93a0e] text-white" : "bg-[#f4f1ed] text-[#6e6862]"}`}>{i + 1}</span>
                  <span className="min-w-0 flex-1 text-sm font-semibold text-[#252321]">{action.text}</span>
                  <ChevronRight className="size-4 text-[#8a837b] transition group-hover:translate-x-1 group-hover:text-[#ef4a18]" />
                </Link>
              ))}
            </div>
          </div>

          <div className={card}>
            <Heading icon={BriefcaseBusiness} title="Your skills" text={skillNames.length ? `${skillNames.length} on your profile.` : "None on your profile yet."} />
            <div className="mt-6 flex flex-wrap gap-2">
              {skillNames.slice(0, 14).map((skill) => <span key={skill} className="rounded-lg border border-[#e8e1da] bg-[#faf8f5] px-3 py-1.5 text-sm font-medium text-[#252321]">{skill}</span>)}
              {skillNames.length > 14 && <span className="px-2 py-1.5 text-sm text-[#6f6861]">and {skillNames.length - 14} more</span>}
            </div>
            <Link href="/profile" className="mt-6 inline-block text-sm font-semibold text-[#b5350c] hover:underline">{skillNames.length ? "Edit skills" : "Add skills"}</Link>
          </div>
        </section>

        <section className={`mt-8 ${card}`}>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <Heading icon={Award} title="Roles that fit you, and what to learn" text="Calculated from your skills and the job postings we have stored from the last 30 days." />
            <Link href="/linkedin-jobs" className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-[#c93a0e] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#a92f0a]">
              See matching jobs <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {topRoles.length ? (
            <div className="mt-7 grid gap-5 md:grid-cols-3">
              {topRoles.map((role) => (
                <div key={role.title} className="rounded-2xl border border-[#eee8e2] bg-[#faf8f5] p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-bold text-[#171716]">{role.title}</h3>
                    <span className="shrink-0 text-sm font-bold text-[#b5350c]">{role.match_score}% fit</span>
                  </div>
                  <p className={`mt-4 ${label}`}>{role.missing_skills?.length ? "Skills to add" : "Skills"}</p>
                  <p className="mt-1 text-sm leading-relaxed text-[#524d47]">{role.missing_skills?.length ? role.missing_skills.slice(0, 4).join(", ") : "You have the usual skills for this role."}</p>
                  {role.market_demand && <p className="mt-4 border-t border-[#eee8e2] pt-3 text-xs text-[#6f6861]">{role.market_demand.postings_30d} {role.market_demand.postings_30d === 1 ? "posting" : "postings"} in the last 30 days</p>}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-7 text-sm text-[#6f6861]">{loading ? "Loading…" : "Add a few skills to your profile to see which roles fit."}</p>
          )}
        </section>
      </main>
    </div>
  )
}

/** Goals saved as a slug ("software-engineer") are written out; no goal stays empty. */
function humanizeGoal(goal?: string | null) {
  return goal ? humanizeRole(goal) : ""
}

export default function DashboardPage() {
  return <ProtectedRoute><Dashboard /></ProtectedRoute>
}
