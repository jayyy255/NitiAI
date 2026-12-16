"use client"

import { useState, useRef, useCallback, useEffect } from "react"

interface UseVoiceRecorderReturn {
  isRecording: boolean
  isPaused: boolean
  duration: number
  audioBlob: Blob | null
  audioUrl: string | null
  audioLevel: number
  startRecording: () => Promise<void>
  stopRecording: () => void
  cancelRecording: () => void
  resetRecording: () => void
  error: string | null
}

const MAX_DURATION = 25 // seconds (Sarvam STT limit is 30s, we stop at 25 for safety)

export function useVoiceRecorder(): UseVoiceRecorderReturn {
  const [isRecording, setIsRecording] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [duration, setDuration] = useState(0)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [audioLevel, setAudioLevel] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const startTimeRef = useRef<number>(0)
  const streamRef = useRef<MediaStream | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const animationFrameRef = useRef<number | null>(null)
  const discardOnStopRef = useRef(false)
  const speechStartedRef = useRef(false)
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const recordingStartedAtRef = useRef(0)
  const startingRef = useRef(false)

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current)
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current)
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
      }
      if (audioUrl) URL.revokeObjectURL(audioUrl)
    }
  }, [audioUrl])

  // Audio level monitoring
  const monitorAudioLevel = useCallback(() => {
    if (!analyserRef.current) return

    const dataArray = new Uint8Array(analyserRef.current.fftSize)
    
    const updateLevel = () => {
      if (!analyserRef.current) return
      analyserRef.current.getByteTimeDomainData(dataArray)
      
      // Calculate RMS amplitude
      let sum = 0
      for (let i = 0; i < dataArray.length; i++) {
        const sample = (dataArray[i] - 128) / 128
        sum += sample * sample
      }
      const rms = Math.sqrt(sum / dataArray.length)
      const level = Math.min(1, rms * 3)
      setAudioLevel(level) // Amplify for visual effect

      // In call mode, finish a turn naturally after the speaker pauses.
      // A short grace period prevents the recorder from stopping during mic warm-up.
      if (level > 0.04) {
        speechStartedRef.current = true
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current)
          silenceTimerRef.current = null
        }
      } else if (
        speechStartedRef.current &&
        Date.now() - recordingStartedAtRef.current > 900 &&
        !silenceTimerRef.current
      ) {
        silenceTimerRef.current = setTimeout(() => {
          if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop()
          silenceTimerRef.current = null
        }, 1200)
      }

      animationFrameRef.current = requestAnimationFrame(updateLevel)
    }

    updateLevel()
  }, [])

  const startRecording = useCallback(async () => {
    if (startingRef.current) return // still waiting for the microphone
    startingRef.current = true
    discardOnStopRef.current = false
    try {
      setError(null)
      setAudioBlob(null)
      setAudioUrl(null)
      chunksRef.current = []
      speechStartedRef.current = false
      recordingStartedAtRef.current = Date.now()

      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000,
        },
      })
      streamRef.current = stream

      // Set up audio analysis for level monitoring
      const audioContext = new AudioContext()
      const source = audioContext.createMediaStreamSource(stream)
      const analyser = audioContext.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      analyserRef.current = analyser
      monitorAudioLevel()

      // Determine supported MIME type
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "audio/mp4"

      const mediaRecorder = new MediaRecorder(stream, { mimeType })
      mediaRecorderRef.current = mediaRecorder

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data)
        }
      }

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType })
        if (!discardOnStopRef.current) {
          setAudioBlob(blob)
          const url = URL.createObjectURL(blob)
          setAudioUrl(url)
        }
        discardOnStopRef.current = false
        speechStartedRef.current = false
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current)
          silenceTimerRef.current = null
        }
        setIsRecording(false)
        setAudioLevel(0)

        // Stop audio monitoring
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current)
        }

        // Stop all tracks
        stream.getTracks().forEach((track) => track.stop())
        analyserRef.current = null
        audioContext.close().catch(() => undefined)
      }

      // Start recording with 250ms time slices
      mediaRecorder.start(250)
      setIsRecording(true)
      startTimeRef.current = Date.now()

      // Duration timer
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000)
        setDuration(elapsed)

        // Auto-stop at max duration
        if (elapsed >= MAX_DURATION) {
          // Nothing was said: drop the silence instead of sending it.
          if (!speechStartedRef.current) discardOnStopRef.current = true
          if (mediaRecorder.state !== "inactive") mediaRecorder.stop()
          if (timerRef.current) clearInterval(timerRef.current)
        }
      }, 100)
    } catch (err) {
      console.error("Microphone access error:", err)
      setError(
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Microphone access denied. Please allow microphone access in your browser settings."
          : "Failed to access microphone. Please check your device settings."
      )
    } finally {
      startingRef.current = false
    }
  }, [monitorAudioLevel])

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop()
    }
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }
  }, [])

  const cancelRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      discardOnStopRef.current = true
      mediaRecorderRef.current.stop()
    }
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    setAudioBlob(null)
    setDuration(0)
    speechStartedRef.current = false
  }, [])

  const resetRecording = useCallback(() => {
    stopRecording()
    setAudioBlob(null)
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl)
    }
    setAudioUrl(null)
    setDuration(0)
    setAudioLevel(0)
    setError(null)
    chunksRef.current = []
  }, [stopRecording, audioUrl])

  return {
    isRecording,
    isPaused,
    duration,
    audioBlob,
    audioUrl,
    audioLevel,
    startRecording,
    stopRecording,
    cancelRecording,
    resetRecording,
    error,
  }
}
