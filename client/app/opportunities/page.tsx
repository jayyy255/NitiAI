"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { ArrowRight, RefreshCw } from "lucide-react"
import { DynamicNavbar } from "@/components/dynamic-navbar"
import { ProtectedRoute } from "@/components/protected-route"
import { getCareerRecommendations, type CareerRecommendation } from "@/lib/api"
import "@/app/dashboard/dashboard.css"

const label = "text-xs font-semibold uppercase tracking-wider text-[#6f6861]"
const lakhs = (rupees: number) => `₹${(rupees / 100000).toFixed(1)} lakh a year`

function Skills({ title, skills, have }: { title: string; skills: string[]; have?: boolean }) {
  if (!skills.length) return null
  return (
    <div>
      <p className={label}>{title}</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {skills.map((skill) => (
          <li key={skill} className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${have ? "border-[#bfe3cf] bg-[#effaf3] text-[#17603a]" : "border-[#e8e1da] bg-[#faf8f5] text-[#4d4741]"}`}>{skill}</li>
        ))}
      </ul>
    </div>
  )
}

function Opportunities() {
  const [roles, setRoles] = useState<CareerRecommendation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const { data } = await getCareerRecommendations()
    setError(!data)
    if (data) setRoles(data.recommendations.filter((r) => r.match_score > 0))
    setLoading(false)
  }, [])

  useEffect(() => { void load() }, [load])

  return (
    <div className="dashboard-theme min-h-screen bg-[#fcf9f5]">
      <DynamicNavbar />
      <main className="mx-auto max-w-5xl px-6 pb-20 pt-28">
        <h1 className="text-4xl font-semibold tracking-tight text-[#171716]">Roles that fit you</h1>
        <p className="mt-3 max-w-2xl text-base text-[#6f6861]">
          The fit is calculated from your skills and experience. Openings and pay come from the job postings we stored in the last 30 days.
        </p>

        {loading && <p role="status" className="mt-12 text-[#6f6861]">Comparing your profile with the roles…</p>}

        {!loading && error && (
          <div role="alert" className="mt-10 rounded-2xl border border-[#f0c9bb] bg-[#fff0eb] p-6 text-[#7a2409]">
            <p>The roles could not be loaded.</p>
            <button onClick={load} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold underline"><RefreshCw className="size-4" /> Try again</button>
          </div>
        )}

        {!loading && !error && !roles.length && (
          <p className="mt-10 rounded-2xl border border-[#e8e1da] bg-white p-6 text-[#6f6861]">
            Nothing to compare yet. <Link href="/profile" className="font-semibold text-[#b5350c] underline">Add your skills</Link> or <Link href="/resume-builder" className="font-semibold text-[#b5350c] underline">upload a resume</Link> first.
          </p>
        )}

        {!loading && !error && (
          <ol className="mt-10 space-y-5">
            {roles.map((role, i) => (
              <li key={role.title} className="rounded-3xl border border-[#e8e1da] bg-white p-7">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-[#171716]">{role.title}</h2>
                    {i === 0 && <p className="mt-1 text-sm font-semibold text-[#b5350c]">Best fit right now</p>}
                  </div>
                  <p className="text-2xl font-bold text-[#171716]">{role.match_score}% <span className="text-sm font-medium text-[#6f6861]">fit</span></p>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#f0ddd4]" aria-hidden>
                  <div className="h-full rounded-full bg-[#ef4a18]" style={{ width: `${role.match_score}%` }} />
                </div>

                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                  <Skills title="You have" skills={role.matched_skills || []} have />
                  <Skills title="To learn" skills={role.missing_skills || []} />
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#eee8e2] pt-5 text-sm text-[#4d4741]">
                  <p>
                    {role.market_demand
                      ? <>{role.market_demand.postings_30d} openings{role.market_demand.median_salary ? <> · middle pay {lakhs(role.market_demand.median_salary)}</> : null}</>
                      : "No stored openings for this role"}
                  </p>
                  <div className="flex gap-4 font-semibold text-[#b5350c]">
                    <Link href="/ai-planner" className="hover:underline">Plan the learning</Link>
                    <Link href="/linkedin-jobs" className="inline-flex items-center gap-1.5 hover:underline">Find jobs <ArrowRight className="size-4" /></Link>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </main>
    </div>
  )
}

export default function OpportunitiesPage() {
  return <ProtectedRoute><Opportunities /></ProtectedRoute>
}
