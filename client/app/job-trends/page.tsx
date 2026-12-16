"use client"

import ReactMarkdown from 'react-markdown'
import { DynamicNavbar } from "@/components/dynamic-navbar"
import { ProtectedRoute } from "@/components/protected-route"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { TrendingUp, BarChart3, Activity, MessageSquare, Bot, Send } from "lucide-react"
import { Spinner } from "@/components/ui/spinner"
import { useState, useEffect, useCallback } from "react"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer
} from 'recharts'
import { getMarketTrends, type MarketTrends, chatInsights } from "@/lib/api"
import "@/app/dashboard/dashboard.css"

interface ChatMessage {
  role: 'user' | 'ai'
  content: string
}

const lakh = (value: number) => `₹${Math.round(value / 100000)}L`

export default function JobTrendsPage() {
  const [loading, setLoading] = useState(true)
  const [market, setMarket] = useState<MarketTrends | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)

  // Chat State
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputValue, setInputValue] = useState("")
  const [chatLoading, setChatLoading] = useState(false)

  const handleSendMessage = async (text: string) => {
    if (!text.trim()) return

    const userMsg: ChatMessage = { role: 'user', content: text }
    setMessages(prev => [...prev, userMsg])
    setInputValue("")
    setChatLoading(true)

    try {
      const result = await chatInsights(text)
      if (result.data) {
        let cleanResponse = result.data.response

        // Step 1: Normalize escaped newlines and quotes
        // Sometimes the API returns \\n instead of \n
        cleanResponse = cleanResponse
          .replace(/\\n/g, '\n')      // Escaped newlines -> real newlines
          .replace(/\\"/g, '"')        // Escaped quotes
          .replace(/\\/g, '')          // Any remaining escapes
          .trim()

        // Step 2: Try to parse as JSON (in case AI still returns JSON)
        try {
          const parsed = JSON.parse(cleanResponse)

          // Case 1: Simple Answer
          if (parsed.answer) {
            cleanResponse = parsed.answer
          }
          // Case 2: Industry Fit Analysis
          else if (parsed.industry_fit && parsed.specific_areas) {
            let md = `### 🎯 Industry Fit\n\n${parsed.industry_fit}\n\n`
            md += `**Recommended Focus Areas:**\n\n`
            parsed.specific_areas.forEach((area: any) => {
              md += `- **${area.area}:** ${area.reason}\n`
            })
            if (parsed.note) {
              md += `\n> *${parsed.note}*`
            }
            cleanResponse = md
          }
          // Case 3: Industry Recommendation format
          else if (parsed.industry_recommendation && parsed.suggested_roles) {
            let md = `### 🎯 ${parsed.industry_recommendation}\n\n${parsed.reasoning}\n\n`
            md += `**Suggested Roles:**\n`
            parsed.suggested_roles.forEach((role: string) => {
              md += `- ${role}\n`
            })
            if (parsed.actionable_advice) {
              md += `\n**Next Steps:** ${parsed.actionable_advice}`
            }
            cleanResponse = md
          }
          // Case 4: Generic Object
          else if (typeof parsed === 'object') {
            cleanResponse = "```json\n" + JSON.stringify(parsed, null, 2) + "\n```"
          }
        } catch (e) {
          // Not JSON - that's good! Use as plain text
        }

        setMessages(prev => [...prev, { role: 'ai', content: cleanResponse }])
      } else {
        setMessages(prev => [...prev, { role: 'ai', content: "I'm having trouble connecting to the market data server. Please try again." }])
      }
    } catch (err) {
      console.error("Chat error:", err)
      setMessages(prev => [...prev, { role: 'ai', content: "An error occurred while analyzing. Please try again." }])
    } finally {
      setChatLoading(false)
    }
  }

  const loadMarket = useCallback(async () => {
    setLoading(true)
    const response = await getMarketTrends()
    if (response.data) setMarket(response.data)
    setLoadFailed(!response.data)
    setLoading(false)
  }, [])

  useEffect(() => { void loadMarket() }, [loadMarket])

  const roles = (market?.roles || []).filter((r) => r.postings > 0).slice(0, 8)
  // A median of one or two adverts says nothing about a role.
  const salaries = (market?.roles || []).filter((r) => r.median_salary && r.salary_samples >= 3).slice(0, 8)

  return (
    <ProtectedRoute>
      <div className="dashboard-theme">
        <DynamicNavbar />
        <main className="min-h-screen bg-background pt-28 pb-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            {/* Header */}
            <section className="mb-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <TrendingUp className="w-8 h-8 text-primary" />
                    <h1 className="text-4xl font-bold">Job Market Insights</h1>
                  </div>
                  <p className="text-muted-foreground">
                    Counted from real job postings: roles, salaries, skills and places.
                  </p>
                </div>
              </div>
            </section>

            {loading && <div className="flex justify-center p-12"><Spinner className="size-8 text-primary" /></div>}

            {!loading && (loadFailed || !market?.total_postings) && (
              <Card className="mb-12 items-start gap-3 p-6" role={loadFailed ? "alert" : undefined}>
                <p className="text-foreground">{loadFailed ? "Job market data could not be loaded." : "No job postings from the last 30 days are stored yet, so there is nothing to count."}</p>
                {loadFailed && <Button onClick={() => loadMarket()}>Try again</Button>}
              </Card>
            )}

            {!loading && !!market?.total_postings && (
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-12">
                <Card className="bg-card/50 border-border/40">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2"><BarChart3 className="w-5 h-5 text-primary" /> Job postings by role</CardTitle>
                    <CardDescription>{market.total_postings} stored postings from the last {market.window_days} days</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[320px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={roles} layout="vertical" margin={{ left: 10, right: 30 }}>
                          <XAxis type="number" allowDecimals={false} stroke="#6f6861" fontSize={12} tickLine={false} axisLine={false} />
                          <YAxis type="category" dataKey="role" width={150} stroke="#6f6861" fontSize={12} tickLine={false} axisLine={false} />
                          <Tooltip cursor={{ fill: "rgba(239,74,24,.08)" }} formatter={(value: number) => [value, "Postings"]} />
                          <Bar dataKey="postings" fill="#ef4a18" radius={[0, 4, 4, 0]} barSize={18} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-card/50 border-border/40">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2"><Activity className="w-5 h-5 text-primary" /> Median advertised salary</CardTitle>
                    <CardDescription>Per year, only roles with at least 3 postings that name a salary</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {salaries.length ? (
                      <div className="h-[320px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={salaries} layout="vertical" margin={{ left: 10, right: 30 }}>
                            <XAxis type="number" stroke="#6f6861" fontSize={12} tickLine={false} axisLine={false} tickFormatter={lakh} />
                            <YAxis type="category" dataKey="role" width={150} stroke="#6f6861" fontSize={12} tickLine={false} axisLine={false} />
                            <Tooltip cursor={{ fill: "rgba(239,74,24,.08)" }} formatter={(value: number) => [`₹${value.toLocaleString("en-IN")}`, "Median salary"]} />
                            <Bar dataKey="median_salary" fill="#171716" radius={[0, 4, 4, 0]} barSize={18} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    ) : <p className="text-muted-foreground">Too few postings name a salary.</p>}
                  </CardContent>
                </Card>
              </section>
            )}

            {/* MARKET INTELLIGENCE CHAT */}
            <h2 className="text-2xl font-bold mb-6 ml-1 flex items-center gap-2 mt-12">
              <MessageSquare className="w-6 h-6 text-blue-500" />
              Market Intelligence Chat
            </h2>

            <section className="mb-12 animate-in fade-in slide-in-from-bottom-5 duration-700">
              <Card className="bg-card/50 backdrop-blur-sm border-border/40 h-[600px] flex flex-col">
                <CardHeader className="border-b border-border/50 pb-4">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Bot className="w-5 h-5 text-primary" />
                    Strategic Career Advisor
                  </CardTitle>
                  <CardDescription>
                    Ask questions about your profile, market trends, or skill gaps.
                  </CardDescription>
                </CardHeader>

                <CardContent className="flex-1 overflow-y-auto p-4 space-y-4" id="chat-container">
                  {messages.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground opacity-80">
                      <Bot className="w-12 h-12 mb-4 text-primary/20" />
                      <p className="mb-4">Ask me about your profile and the job market.</p>
                      <p className="text-sm">Try asking:</p>
                      <div className="flex flex-wrap gap-2 justify-center mt-2 max-w-md">
                        {["What skills should I learn next?", "How can I increase my salary?", "Am I ready for a Senior role?", "Which industry fits me best?"].map(q => (
                          <Badge
                            key={q}
                            variant="outline"
                            className="cursor-pointer hover:bg-primary/10 transition-colors py-1 px-3"
                            onClick={() => handleSendMessage(q)}
                          >
                            {q}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {messages.map((msg, i) => (
                    <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`
                            max-w-[85%] rounded-lg p-4 text-sm leading-relaxed
                            ${msg.role === 'user'
                          ? 'bg-primary text-primary-foreground rounded-tr-none'
                          : 'bg-muted/50 border border-border rounded-tl-none prose prose-sm dark:prose-invert max-w-none'}
                          `}>
                        {msg.role === 'ai' ? (
                          <ReactMarkdown
                            components={{
                              strong: ({ node, ...props }) => <span className="font-bold text-primary" {...props} />,
                              ul: ({ node, ...props }) => <ul className="list-disc pl-4 space-y-1 my-2" {...props} />,
                              li: ({ node, ...props }) => <li className="marker:text-primary" {...props} />,
                              p: ({ node, ...props }) => <p className="mb-2 last:mb-0" {...props} />,
                            }}
                          >
                            {msg.content}
                          </ReactMarkdown>
                        ) : (
                          msg.content
                        )}
                      </div>
                    </div>
                  ))}

                  {chatLoading && (
                    <div className="flex justify-start">
                      <div className="bg-muted/50 border border-border rounded-lg rounded-tl-none p-4 flex items-center gap-2">
                        <Spinner className="w-4 h-4 text-primary" />
                        <span className="text-xs text-muted-foreground">Analyzing market data...</span>
                      </div>
                    </div>
                  )}
                </CardContent>

                <div className="p-4 border-t border-border/50 bg-card/30">
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      handleSendMessage(inputValue)
                    }}
                  >
                    <input
                      className="flex-1 bg-background border border-input rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                      placeholder="Ask specifically about your career path..."
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      disabled={chatLoading}
                    />
                    <Button type="submit" size="icon" disabled={!inputValue.trim() || chatLoading}>
                      <Send className="w-4 h-4" />
                    </Button>
                  </form>
                </div>
              </Card>
            </section>

            {!loading && !!market?.total_postings && (
              <section className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {[
                  { title: "Most requested skills", rows: market.top_skills.slice(0, 8).map((s) => [s.skill, `${Math.round(s.share * 100)}% of postings`]) },
                  { title: "Skills on the rise", rows: market.rising_skills.filter((s) => s.growth_pct > 0 && s.prior > 0).slice(0, 8).map((s) => [s.skill, `+${Math.round(s.growth_pct)}% this week`]) },
                  { title: "Where the jobs are", rows: market.top_locations.slice(0, 8).map((l) => [l.city, `${l.n} postings`]) },
                ].map(({ title, rows }) => (
                  <Card key={title} className="p-6 border-border/40 bg-card/50">
                    <h2 className="text-lg font-semibold">{title}</h2>
                    {rows.length ? (
                      <ul className="divide-y divide-border">
                        {rows.map(([name, value]) => <li key={name} className="flex justify-between gap-4 py-2.5 text-sm"><span className="font-medium text-foreground">{name}</span><span className="text-muted-foreground">{value}</span></li>)}
                      </ul>
                    ) : <p className="text-sm text-muted-foreground">Not enough history to compare yet.</p>}
                  </Card>
                ))}
              </section>
            )}
          </div>
        </main>
      </div>
    </ProtectedRoute>
  )
}
