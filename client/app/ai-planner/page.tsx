"use client"

import { DynamicNavbar } from "@/components/dynamic-navbar"
import { ProtectedRoute } from "@/components/protected-route"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Brain, Sparkles } from "lucide-react"
import { Spinner } from "@/components/ui/spinner"
import { useState, useEffect } from "react"
import { generateRoadmap, getRoadmap, getMilestones, getTasks, getProgress } from "@/lib/plannerApi"
import { RoadmapTimeline } from "@/components/ai-planner/RoadmapTimeline"
import { TaskKanban } from "@/components/ai-planner/TaskKanban"
import { ProgressDashboard } from "@/components/ai-planner/ProgressDashboard"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { toast } from "sonner"
import "@/app/dashboard/dashboard.css"

interface Roadmap {
  id: string
  title: string
  description: string
  total_tasks: number
  completed_tasks: number
  progress_percentage: number
  estimated_hours: number
}

interface Task {
  id: string
  title: string
  description: string
  status: 'todo' | 'in-progress' | 'completed'
  priority: 'low' | 'medium' | 'high' | 'critical'
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  estimated_hours: number
  milestone_title: string
  dependencies: any[]
  is_blocked: boolean
}

interface Milestone {
  id: string
  title: string
  description: string
  sequence_order: number
  progress_percentage: number
  total_tasks: number
  completed_tasks: number
}

export default function AIPlannerPage() {
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [progress, setProgress] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [activeTab, setActiveTab] = useState("kanban")

  useEffect(() => {
    loadPlannerData(true)
  }, [])

  // Only the first load shows the page spinner; later refreshes keep the board in place.
  const loadPlannerData = async (first = false) => {
    if (first) setLoading(true)
    try {
      const roadmapRes = await getRoadmap()
      if (roadmapRes.roadmap) {
        const [milestonesRes, tasksRes, progressRes] = await Promise.all([
          getMilestones(),
          getTasks(),
          getProgress()
        ])
        setMilestones(milestonesRes.milestones || [])
        setTasks(tasksRes.tasks || [])
        setProgress(progressRes.progress)
      }
      setRoadmap(roadmapRes.roadmap)
      setLoadFailed(false)
    } catch (e) {
      console.warn("Planner data load error:", e)
      if (first) setLoadFailed(true)
      else toast.error("Could not refresh your roadmap.")
    } finally {
      setLoading(false)
    }
  }

  const handleGenerateRoadmap = async () => {
    setConfirming(false)
    setGenerating(true)
    try {
      const result = await generateRoadmap()
      await loadPlannerData()
      if (result.source === "template") toast.info("The AI is busy, so this is our standard roadmap for your level.")
      else toast.success("Your new roadmap is ready.")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create a roadmap. Please try again.")
    } finally {
      setGenerating(false)
    }
  }

  return (
    <ProtectedRoute>
      <div className="dashboard-theme min-h-screen bg-[#fcf9f5] flex flex-col">
        <DynamicNavbar />
        <main className="flex-1 pt-24 lg:pt-28 pb-8 px-4 sm:px-6 lg:px-8 max-w-[1440px] mx-auto w-full">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ef4a18]/20 bg-[#fff0eb] px-3.5 py-1 text-xs font-semibold text-[#ef4a18]">
                  <Brain className="size-3.5" /> AI Planned Learning
                </span>
                <h1 className="mt-3 text-3xl font-bold text-[#171716]">Learning Roadmap</h1>
                <p className="mt-1 text-sm text-[#77716b]">Personalized milestone planning tailored to your career goal.</p>
              </div>
              <Button onClick={() => roadmap ? setConfirming(true) : handleGenerateRoadmap()} disabled={generating || loading || loadFailed} className="bg-[#ef4a18] hover:bg-[#d93d10] text-white font-bold rounded-xl text-xs px-5 py-2.5">
                {generating ? <Spinner className="size-4 mr-2" /> : <Sparkles className="size-4 mr-2" />}
                {generating ? "Creating, up to a minute..." : roadmap ? "New Roadmap" : "Generate AI Roadmap"}
              </Button>
            </div>

            {loading ? (
              <div className="flex justify-center p-12"><Spinner className="size-8 text-[#ef4a18]" /></div>
            ) : loadFailed ? (
              <Card className="p-12 text-center space-y-4">
                <h3 className="text-lg font-bold text-[#171716]">Your roadmap could not be loaded</h3>
                <Button onClick={() => loadPlannerData(true)} className="mx-auto">Try again</Button>
              </Card>
            ) : roadmap ? (
              <>
              <div>
                <h2 className="text-xl font-bold text-[#171716]">{roadmap.title}</h2>
                {roadmap.description && <p className="mt-1 max-w-3xl text-sm text-[#77716b]">{roadmap.description}</p>}
              </div>
              <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
                <TabsList className="bg-white border border-[#e8e1da] rounded-xl p-1">
                  <TabsTrigger value="kanban" className="rounded-lg text-xs font-bold">Tasks</TabsTrigger>
                  <TabsTrigger value="timeline" className="rounded-lg text-xs font-bold">Timeline</TabsTrigger>
                  <TabsTrigger value="progress" className="rounded-lg text-xs font-bold">Progress</TabsTrigger>
                </TabsList>
                <TabsContent value="kanban"><TaskKanban tasks={tasks} onUpdate={loadPlannerData} /></TabsContent>
                <TabsContent value="timeline"><RoadmapTimeline milestones={milestones} tasks={tasks} /></TabsContent>
                <TabsContent value="progress"><ProgressDashboard progress={progress} tasks={tasks} onUpdate={loadPlannerData} onNewRoadmap={() => setConfirming(true)} /></TabsContent>
              </Tabs>
              </>
            ) : (
              <Card className="p-12 text-center border-[#e8e1da] rounded-3xl space-y-4">
                <Brain className="size-12 mx-auto text-[#ef4a18]" />
                <h3 className="text-lg font-bold text-[#171716]">No active roadmap generated yet</h3>
                <p className="text-xs text-[#77716b]">Click below to create your personalized learning roadmap from your career goal and skills.</p>
                <Button onClick={handleGenerateRoadmap} disabled={generating} className="bg-[#ef4a18] hover:bg-[#d93d10] text-white font-bold rounded-xl text-xs px-6 py-2.5">
                  Generate First AI Roadmap
                </Button>
              </Card>
            )}
          </div>
        </main>
        <AlertDialog open={confirming} onOpenChange={setConfirming}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Replace your roadmap?</AlertDialogTitle>
              <AlertDialogDescription>
                This deletes your current tasks, notes and progress ({progress?.completed_tasks || 0} of {tasks.length} tasks completed) and creates a new roadmap.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep current</AlertDialogCancel>
              <AlertDialogAction onClick={handleGenerateRoadmap}>Replace</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </ProtectedRoute>
  )
}
