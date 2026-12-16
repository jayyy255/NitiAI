"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { useRouter } from "next/navigation"
import { motion, AnimatePresence } from "motion/react"
import { Mic, MicOff, PhoneOff, Volume2, VolumeX, Globe, Loader2, AlertCircle, ArrowRight, User, Bot, RotateCcw, FileText, Play, Save, Send } from "lucide-react"
import { DynamicNavbar } from "@/components/dynamic-navbar"
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder"
import {
  startVoiceSession,
  sendVoiceAnswer,
  saveVoiceResume,
  period,
  type VoiceResume,
} from "@/lib/api"
import { ProtectedRoute } from "@/components/protected-route"

const SUPPORTED_LANGUAGES: Record<string, string> = {
  "en-IN": "English",
  "hi-IN": "हिंदी",
  "bn-IN": "বাংলা",
  "ta-IN": "தமிழ்",
  "te-IN": "తెలుగు",
  "kn-IN": "ಕನ್ನಡ",
  "ml-IN": "മലയാളം",
  "mr-IN": "मराठी",
  "gu-IN": "ગુજરાતી",
  "pa-IN": "ਪੰਜਾਬੀ",
  "od-IN": "ଓଡ଼ିଆ",
}

const STEP_NAMES = ["About you", "Education", "Experience", "Skills", "Projects"]
const START = { stepIndex: 0, followedUp: false, done: false }
const hasContent = (r: VoiceResume) => Object.values(r).some((v) => v && v.length > 0)

interface ChatMessage {
  id: string
  role: "user" | "ai"
  content: string
}

function VoiceResume() {
  const router = useRouter()
  const recorder = useVoiceRecorder()
  const chatEndRef = useRef<HTMLDivElement>(null)
  
  const [language, setLanguage] = useState("en-IN")
  const [enableTTS, setEnableTTS] = useState(true)
  const [resumeData, setResumeData] = useState<VoiceResume>({})
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([])
  
  const [phase, setPhase] = useState<"welcome" | "interview">("welcome")
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPlayingAudio, setIsPlayingAudio] = useState(false)
  const [callActive, setCallActive] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [callDuration, setCallDuration] = useState(0)
  const [progress, setProgress] = useState(START)
  const [totalSteps, setTotalSteps] = useState(STEP_NAMES.length)
  const [draft, setDraft] = useState("")
  const [isStarting, setIsStarting] = useState(false)
  const [saveState, setSaveState] = useState<"idle" | "saving" | "confirm">("idle")
  const typing = draft.trim() !== ""
  // Answers that arrive after "Start over" belong to the old conversation and are ignored.
  const sessionRef = useRef(0)
  
  const audioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [chatHistory, isProcessing])

  useEffect(() => {
    if (!callActive) return
    const timer = window.setInterval(() => setCallDuration((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [callActive])

  const mayListen = phase === "interview" && callActive && !isMuted && !isProcessing && !isPlayingAudio && !typing && saveState === "idle"
  const { isRecording, audioBlob, error: micError, startRecording, cancelRecording } = recorder

  useEffect(() => {
    // A blocked microphone stays blocked until the person turns it on again, so do not keep asking.
    if (mayListen && !isRecording && !audioBlob && !micError) void startRecording()
    if (!mayListen && isRecording) cancelRecording()
  }, [mayListen, isRecording, audioBlob, micError, startRecording, cancelRecording])

  useEffect(() => () => { audioRef.current?.pause() }, [])

  const playBase64Audio = useCallback((base64: string) => {
    try {
      if (audioRef.current) {
        audioRef.current.pause()
      }
      const audio = new Audio(`data:audio/wav;base64,${base64}`)
      audioRef.current = audio
      setIsPlayingAudio(true)
      audio.onended = () => setIsPlayingAudio(false)
      audio.onerror = () => setIsPlayingAudio(false)
      audio.play().catch(() => setIsPlayingAudio(false))
    } catch { setIsPlayingAudio(false) }
  }, [])

  const handleStartSession = useCallback(async () => {
    setError(null)
    setIsStarting(true)
    const result = await startVoiceSession(language, enableTTS)
    setIsStarting(false)
    if (!result.data) {
      setError(result.error || "Failed to start session")
      return
    }
    if (enableTTS && result.data.aiResponseAudio) playBase64Audio(result.data.aiResponseAudio)
    setChatHistory([{ id: crypto.randomUUID(), role: "ai", content: result.data.aiResponse }])
    setTotalSteps(result.data.totalSteps)
    setProgress(START)
    setPhase("interview")
    setCallActive(true)
    setIsMuted(false)
    setCallDuration(0)
  }, [language, enableTTS, playBase64Audio])

  const toggleMute = () => {
    if (micError) { recorder.resetRecording(); setIsMuted(false); return } // try the microphone again
    setIsMuted((muted) => !muted)
  }

  const stopSpeaking = () => {
    audioRef.current?.pause()
    setIsPlayingAudio(false)
  }

  // Pausing keeps everything collected so far.
  const toggleCall = () => {
    stopSpeaking()
    if (!callActive) setIsMuted(false)
    setCallActive(!callActive)
  }

  const startOver = () => {
    if (hasContent(resumeData) && !window.confirm("Start over? What you have told the recruiter so far will be deleted.")) return
    sessionRef.current++
    stopSpeaking()
    cancelRecording()
    recorder.resetRecording()
    setCallActive(false)
    setResumeData({})
    setChatHistory([])
    setProgress(START)
    setDraft("")
    setError(null)
    setIsProcessing(false)
    setSaveState("idle")
    setPhase("welcome")
  }

  const submitAnswer = useCallback(async (answer: { audio: Blob } | { text: string }) => {
    const session = sessionRef.current
    setIsProcessing(true)
    setError(null)
    const result = await sendVoiceAnswer(answer, {
      language,
      enableTTS,
      resume: resumeData,
      stepIndex: progress.stepIndex,
      followedUp: progress.followedUp || progress.done, // corrections at the end need no follow-up question
      lastQuestion: chatHistory.findLast((m) => m.role === "ai")?.content || "",
    })
    if (session !== sessionRef.current) return
    const turn = result.data
    if (turn) {
      setChatHistory((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: "user", content: turn.originalTranscript },
        { id: crypto.randomUUID(), role: "ai", content: turn.aiResponse },
      ])
      setResumeData(turn.resume)
      setProgress({ stepIndex: turn.stepIndex, followedUp: turn.followedUp, done: turn.done })
      if ("text" in answer) setDraft("")
      if (enableTTS && turn.aiResponseAudio) playBase64Audio(turn.aiResponseAudio)
    } else {
      setError(result.error || "Your answer could not be processed. Please try again.")
    }
    if ("audio" in answer) recorder.resetRecording()
    setIsProcessing(false)
  }, [language, enableTTS, resumeData, progress, chatHistory, playBase64Audio, recorder])

  useEffect(() => {
    if (!isRecording && audioBlob && phase === "interview" && !isProcessing) void submitAnswer({ audio: audioBlob })
  }, [isRecording, audioBlob, phase, isProcessing, submitAnswer])

  const save = async (replace: boolean) => {
    setSaveState("saving")
    setError(null)
    stopSpeaking()
    const result = await saveVoiceResume(resumeData, replace)
    if (result.ok) { router.push("/resume-builder"); return }
    if (!result.exists) setError(result.error || "Could not save your resume.")
    setSaveState(result.exists ? "confirm" : "idle")
  }

  const status = isProcessing ? "Preparing your next question" : !callActive ? "Paused" : micError ? "Microphone is off" : typing ? "Waiting for your text"
    : isMuted ? "You’re muted" : isPlayingAudio ? "Speaking" : isRecording ? "Listening" : "Connecting"
  const micOff = isMuted || !callActive || !!micError

  return (
    <div className="dashboard-theme voice-resume h-screen bg-[#fcf9f5] text-gray-900 overflow-hidden flex flex-col font-sans selection:bg-[#ef4a18] selection:text-white">
      <DynamicNavbar />
      
      <main className="relative z-10 flex-1 flex min-h-0 pt-28 pb-8 px-4 w-full max-w-7xl mx-auto gap-8">
        
        {/* === WELCOME PHASE === */}
        <AnimatePresence mode="wait">
          {phase === "welcome" && (
            <motion.div key="welcome" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 flex flex-col items-center justify-center z-50 bg-[#fcf9f5]">
              <div className="text-center space-y-10 max-w-2xl px-6">
                
                <div className="space-y-6">
                  <p className="mb-4 text-sm font-medium text-[#ef4a18]">VOICE RESUME</p><h1 className="text-5xl md:text-7xl font-bold tracking-tight text-gray-900 leading-[1.1]">
                    Build Your Resume.
                    <br />
                    <span className="text-[#ef4a18]">Conversational Style.</span>
                  </h1>
                  <p className="text-lg text-gray-500 max-w-xl mx-auto leading-relaxed">
                    Simply chat with our AI recruiter in your native language. Correct mistakes on the fly and watch your document structure itself automatically.
                  </p>
                </div>

                {/* Language selector */}
                <div className="max-w-xl mx-auto space-y-5">
                  <div className="flex items-center justify-center gap-2 text-sm font-medium text-gray-400 uppercase tracking-widest">
                    <Globe className="w-4 h-4" /> Select Language
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                    {Object.entries(SUPPORTED_LANGUAGES).map(([code, name]) => (
                      <button key={code} onClick={() => setLanguage(code)}
                        className={`px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 border ${language === code
                          ? "bg-[#ef4a18] border-[#ef4a18] text-white shadow-[0_8px_18px_rgba(239,74,24,.2)]"
                          : "bg-white border-[#e8e1da] text-gray-600 hover:border-[#ef4a18] hover:text-[#ef4a18]"
                        }`}>
                        {name}
                      </button>
                    ))}
                  </div>
                  
                  {/* TTS toggle */}
                  <button onClick={() => setEnableTTS(!enableTTS)}
                    className={`flex items-center justify-center gap-3 w-full px-4 py-4 rounded-lg border transition-all ${enableTTS
                      ? "bg-gray-50 border-gray-200 text-gray-900 font-medium"
                      : "bg-white border-gray-100 text-gray-400 hover:border-gray-200 hover:text-gray-600"
                    }`}>
                    {enableTTS ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                    <span className="text-sm">{enableTTS ? "AI Voice Enabled" : "Silent Mode"}</span>
                  </button>
                </div>

                {/* Start button */}
                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                  onClick={handleStartSession} disabled={isStarting}
                  className="disabled:opacity-60 inline-flex items-center gap-3 px-10 py-5 rounded-full bg-[#ef4a18] text-white font-medium text-lg hover:bg-[#d93d10] transition-colors shadow-xl shadow-[#ef4a18]/20">
                  {isStarting ? "Starting…" : "Begin Interview"}
                  {isStarting ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
                </motion.button>

                {error && (
                  <div className="flex items-center gap-2 justify-center text-red-600 text-sm font-medium">
                    <AlertCircle className="w-4 h-4" /> {error}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* === INTERVIEW PHASE === */}
          {phase === "interview" && (
            <>
              {/* Left Column: Chat & Voice Interface */}
              <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="w-full lg:w-1/2 flex flex-col h-full bg-white border border-[#e8e1da] rounded-[24px] overflow-hidden shadow-[0_12px_32px_rgba(61,41,30,.08)]">
                
                {/* Header */}
                <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center relative">
                      <Mic className="w-5 h-5 text-gray-900" />
                      {isPlayingAudio && <span className="absolute top-0 right-0 w-3 h-3 bg-gray-900 border-2 border-white rounded-full animate-ping" />}
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900">AI Recruiter</h3>
                      <p className="text-xs text-gray-600 font-medium">{progress.done ? "All topics covered" : `Topic ${progress.stepIndex + 1} of ${totalSteps}: ${STEP_NAMES[progress.stepIndex] ?? ""}`}</p>
                    </div>
                  </div>
                  <button onClick={startOver} aria-label="Start over" className="p-2.5 text-gray-500 hover:text-gray-900 transition-colors rounded-lg hover:bg-gray-100" title="Start Over">
                    <RotateCcw className="w-5 h-5" />
                  </button>
                </div>

                {/* Chat Log Scroll Area */}
                <div className="flex-1 overflow-y-auto p-6 space-y-8 scrollbar-thin scrollbar-thumb-gray-200 scrollbar-track-transparent bg-white">
                  {chatHistory.map((msg, i) => (
                    <motion.div key={msg.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
                      className={`flex gap-4 ${msg.role === "user" ? "flex-row-reverse" : ""}`}>
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border ${msg.role === "ai" ? "bg-gray-50 border-gray-200 text-gray-900" : "bg-white border-gray-200 text-gray-900"}`}>
                        {msg.role === "ai" ? <Bot className="w-5 h-5" /> : <User className="w-5 h-5" />}
                      </div>
                      <div className={`max-w-[85%] px-5 py-4 ${msg.role === "ai" ? "bg-gray-50 border border-gray-100 rounded-2xl rounded-tl-sm text-gray-800" : "bg-white border border-gray-200 shadow-sm rounded-2xl rounded-tr-sm text-gray-900"}`}>
                        <p className="text-[15px] leading-relaxed">{msg.content}</p>
                      </div>
                    </motion.div>
                  ))}
                  
                  {isProcessing && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-4">
                      <div className="w-10 h-10 rounded-full bg-gray-50 border border-gray-200 text-gray-900 flex items-center justify-center shrink-0">
                        <Loader2 className="w-5 h-5 animate-spin" />
                      </div>
                      <div className="bg-gray-50 border border-gray-100 rounded-2xl rounded-tl-sm px-6 py-5 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-gray-400 animate-bounce" />
                        <span className="w-2 h-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: "0.2s" }} />
                        <span className="w-2 h-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: "0.4s" }} />
                      </div>
                    </motion.div>
                  )}
                  <div ref={chatEndRef} className="h-4" />
                </div>

                {/* Voice Controls Area */}
                <div className="p-4 sm:p-6 bg-white border-t border-gray-100 flex flex-col items-center gap-4">
                  
                  {/* Waveform visualization */}
                  <div className="hidden sm:flex items-center justify-center gap-1.5 h-10">
                    {Array.from({ length: 32 }).map((_, i) => (
                      <motion.div key={i}
                        animate={{ height: recorder.isRecording ? `${Math.max(4, recorder.audioLevel * 40 * (0.5 + Math.random() * 0.5))}px` : 4 }}
                        transition={{ duration: 0.1 }}
                        className={`w-1 rounded-full ${recorder.isRecording ? "bg-red-500" : "bg-gray-200"}`}
                      />
                    ))}
                  </div>

                  <div className="w-full rounded-2xl border border-[#eadfd7] bg-[#fffaf7] p-4">
                    <div className="flex items-center gap-3">
                      <span className={`grid size-10 shrink-0 place-items-center rounded-full ${micOff ? "bg-[#f3ece7] text-[#6f6861]" : "bg-[#fff0eb] text-[#ef4a18]"}`}>
                        {isProcessing ? <Loader2 className="size-4 animate-spin" /> : micOff ? <MicOff className="size-4" /> : <Mic className="size-4" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#252321]">Niti AI recruiter</p>
                        <p className="text-xs text-[#6f6861]" aria-live="polite">{status} · {Math.floor(callDuration / 60)}:{String(callDuration % 60).padStart(2, "0")}</p>
                      </div>
                      <button onClick={toggleMute} disabled={isProcessing || !callActive} aria-label={isMuted || micError ? "Turn microphone on" : "Mute"}
                        className={`grid size-11 shrink-0 place-items-center rounded-full transition disabled:opacity-50 ${isMuted || micError ? "bg-[#ef4a18] text-white" : "border border-[#e6ded7] bg-white text-[#252321]"}`}>
                        {isMuted || micError ? <MicOff className="size-4" /> : <Mic className="size-4" />}
                      </button>
                      <button onClick={toggleCall} aria-label={callActive ? "Pause the interview" : "Continue the interview"}
                        className="grid size-11 shrink-0 place-items-center rounded-full bg-[#252321] text-white transition hover:bg-[#ef4a18]">
                        {callActive ? <PhoneOff className="size-4" /> : <Play className="size-4" />}
                      </button>
                    </div>
                    <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (typing && !isProcessing) void submitAnswer({ text: draft.trim() }) }}>
                      <input value={draft} onChange={(e) => { stopSpeaking(); setDraft(e.target.value) }} disabled={isProcessing} maxLength={4000} aria-label="Type your answer"
                        placeholder="Or type your answer" className="min-w-0 flex-1 rounded-lg border border-[#e6ded7] bg-white px-3 py-2.5 text-sm text-[#252321] outline-none placeholder:text-[#8a837b] focus:border-[#ef4a18] disabled:opacity-60" />
                      <button type="submit" disabled={!typing || isProcessing} aria-label="Send answer" className="grid w-11 shrink-0 place-items-center rounded-lg bg-[#252321] text-white disabled:opacity-40"><Send className="size-4" /></button>
                    </form>
                  </div>

                  {saveState === "confirm" ? (
                    <div className="w-full rounded-xl border border-[#eadfd7] p-4 text-sm text-[#252321]" role="alertdialog" aria-label="Replace your resume">
                      <p>You already have a saved resume. Replace it with this one? The old one cannot be restored.</p>
                      <div className="mt-3 flex gap-2">
                        <button onClick={() => save(true)} className="rounded-lg bg-[#c93a0e] px-4 py-2 font-medium text-white">Replace it</button>
                        <button onClick={() => setSaveState("idle")} className="rounded-lg border border-[#e6ded7] px-4 py-2 font-medium">Keep the old one</button>
                      </div>
                    </div>
                  ) : (
                    <button onClick={() => save(false)} disabled={!hasContent(resumeData) || isProcessing || saveState === "saving"}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition disabled:opacity-50 ${progress.done ? "bg-[#c93a0e] text-white" : "border border-[#e6ded7] bg-white text-[#252321] hover:border-[#ef4a18]"}`}>
                      {saveState === "saving" ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                      {saveState === "saving" ? "Saving…" : "Save and open in Resume Builder"}
                    </button>
                  )}

                  {(error || micError) && <div role="alert" className="text-red-700 text-xs font-medium flex items-center gap-1.5 bg-red-50 px-4 py-2 rounded-lg border border-red-100"><AlertCircle className="w-4 h-4 shrink-0" /> {error || `${micError} You can also type your answers.`}</div>}
                </div>
              </motion.div>

              {/* Right Column: Live Resume Preview */}
              <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                className="hidden lg:flex w-1/2 flex-col h-full bg-white rounded-[24px] overflow-hidden shadow-[0_12px_32px_rgba(61,41,30,.08)] border border-[#e8e1da]">
                
                <div className="p-5 bg-gray-50/50 border-b border-gray-100 flex justify-between items-center">
                  <h3 className="font-semibold text-gray-900 flex items-center gap-2"><FileText className="w-5 h-5 text-gray-400" /> Document Preview</h3>
                </div>

                <div className="flex-1 overflow-y-auto p-12 bg-white text-gray-900 space-y-8 font-serif">
                  {/* Empty state watermark */}
                  {!hasContent(resumeData) && (
                    <div className="flex flex-col items-center justify-center h-full text-gray-300 font-sans">
                      <FileText className="w-16 h-16 mb-4 text-gray-200" />
                      <p className="text-lg font-medium text-gray-400">Your document is empty.</p>
                      <p className="text-sm text-gray-400 mt-2 text-center max-w-sm">Begin speaking with the AI to watch your resume build automatically.</p>
                    </div>
                  )}

                  {hasContent(resumeData) && (
                    <>
                      {/* Name */}
                      <div className="border-b-2 border-gray-900 pb-6">
                        <h2 className="text-4xl font-bold text-gray-900 tracking-tight">{resumeData.name || "Your Name"}</h2>
                        {resumeData.title && <p className="text-xl text-gray-600 font-medium mt-2">{resumeData.title}</p>}
                        <div className="flex flex-wrap gap-4 mt-4 text-sm text-gray-500 font-sans font-medium">
                          {resumeData.email && <span>{resumeData.email}</span>}
                          {resumeData.phone && <span>• {resumeData.phone}</span>}
                          {resumeData.location && <span>• {resumeData.location}</span>}
                        </div>
                      </div>
                      
                      {resumeData.summary && (
                        <div>
                          <h3 className="text-sm font-bold text-gray-900 uppercase tracking-widest mb-3 font-sans">Professional Summary</h3>
                          <p className="text-base text-gray-700 leading-relaxed whitespace-pre-wrap">{resumeData.summary}</p>
                        </div>
                      )}

                      {resumeData.experience && resumeData.experience.length > 0 && (
                        <div>
                          <h3 className="text-sm font-bold text-gray-900 uppercase tracking-widest mb-4 font-sans">Work Experience</h3>
                          <div className="space-y-6">
                            {resumeData.experience.map((exp, i) => (
                              <div key={i}>
                                <div className="flex justify-between items-baseline mb-1">
                                  <div className="text-lg font-bold text-gray-900">{exp.title}{exp.company && <span className="font-normal text-gray-600 italic"> {exp.title ? "at " : ""}{exp.company}</span>}</div>
                                  {period(exp) && <div className="text-gray-600 text-sm font-sans font-medium whitespace-nowrap">{period(exp)}</div>}
                                </div>
                                {exp.description && <p className="text-gray-700 mt-2 whitespace-pre-wrap leading-relaxed">{exp.description}</p>}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {resumeData.education && resumeData.education.length > 0 && (
                        <div>
                          <h3 className="text-sm font-bold text-gray-900 uppercase tracking-widest mb-4 font-sans">Education</h3>
                          <div className="space-y-4">
                            {resumeData.education.map((edu, i) => (
                              <div key={i}>
                                <div className="text-lg font-bold text-gray-900">{[edu.degree, edu.field_of_study].filter(Boolean).join(", ")}</div>
                                <div className="text-gray-700 flex justify-between items-baseline mt-1">
                                  <span>{edu.institution}</span>
                                  {edu.graduation_year && <span className="text-gray-600 text-sm font-sans font-medium">{edu.graduation_year}</span>}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {(resumeData.technical_skills?.length || resumeData.soft_skills?.length) ? (
                        <div>
                          <h3 className="text-sm font-bold text-gray-900 uppercase tracking-widest mb-4 font-sans">Skills</h3>
                          <div className="flex flex-wrap gap-2">
                            {resumeData.technical_skills?.map((s, i) => <span key={i} className="px-3 py-1.5 bg-gray-100 text-gray-800 font-sans rounded text-sm font-medium">{s}</span>)}
                            {resumeData.soft_skills?.map((s, i) => <span key={i} className="px-3 py-1.5 bg-gray-50 border border-gray-200 text-gray-600 font-sans rounded text-sm font-medium">{s}</span>)}
                          </div>
                        </div>
                      ) : null}

                      {resumeData.projects && resumeData.projects.length > 0 && (
                        <div>
                          <h3 className="text-sm font-bold text-gray-900 uppercase tracking-widest mb-4 font-sans">Projects</h3>
                          <div className="space-y-4">
                            {resumeData.projects.map((p, i) => (
                              <div key={i}>
                                <span className="text-lg font-bold text-gray-900">{p.name}</span>
                                {p.description && <p className="text-gray-700 mt-1 leading-relaxed">{p.description}</p>}
                                {p.technologies.length > 0 && <p className="text-gray-600 mt-1 text-sm font-sans">{p.technologies.join(", ")}</p>}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {resumeData.certifications && resumeData.certifications.length > 0 && (
                        <div>
                          <h3 className="text-sm font-bold text-gray-900 uppercase tracking-widest mb-4 font-sans">Certifications</h3>
                          <ul className="list-disc pl-5 text-gray-700">{resumeData.certifications.map((c) => <li key={c}>{c}</li>)}</ul>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </main>
    </div>
  )
}

export default function VoiceResumePage() {
  return <ProtectedRoute><VoiceResume /></ProtectedRoute>
}
