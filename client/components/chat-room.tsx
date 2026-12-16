"use client"

import React, { useEffect, useRef, useState } from "react"
import io, { Socket } from "socket.io-client"
import { Bot, Send, User } from "lucide-react"
import ReactMarkdown from "react-markdown"

interface Message {
  id: number
  room: string
  userId?: string
  author: string
  bot: boolean
  message: string
  time: string
}

interface ChatRoomProps {
  roomId: string
  username: string
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })

/** Live room chat. The server sets the author and time of every message, including your own. */
export function ChatRoom({ roomId, username }: ChatRoomProps) {
  const [text, setText] = useState("")
  const [messages, setMessages] = useState<Message[]>([])
  const [me, setMe] = useState("")
  const [botTyping, setBotTyping] = useState(false)
  const [status, setStatus] = useState<"connecting" | "live" | "offline">("connecting")
  const [error, setError] = useState("")
  const socketRef = useRef<Socket | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const socket = io(process.env.NEXT_PUBLIC_API_URL || "http://localhost:5555", {
      auth: (done) => done({ token: localStorage.getItem("token") }),
    })
    socketRef.current = socket
    socket.on("connect", () => socket.emit("join_room", roomId, (res: any) => {
      if (!res.ok) { setStatus("offline"); return setError(res.error) }
      setMe(res.you); setMessages(res.messages); setStatus("live"); setError("")
    }))
    socket.on("disconnect", () => { setStatus("offline"); setBotTyping(false) })
    socket.on("connect_error", (err) => {
      setStatus("offline")
      setError(socket.active ? "Could not connect. Trying again..." : err.message)
    })
    socket.on("receive_message", (m: Message) => setMessages((list) => [...list, m]))
    socket.on("bot_typing", setBotTyping)
    return () => { socket.disconnect() }
  }, [roomId])

  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }) }, [messages, botTyping])

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    const message = text.trim()
    if (!message || status !== "live" || !socketRef.current) return
    setText("")
    socketRef.current.timeout(8000).emit("send_message", { room: roomId, message }, (timedOut: Error | null, res: any) => {
      if (!timedOut && res.ok) return setError("")
      setError(timedOut ? "Your message was not delivered. Please try again." : res.error)
      setText((current) => current || message) // give the text back so it is not lost
    })
  }

  return (
    <div className="flex flex-col h-[600px] w-full bg-card border border-border rounded-xl overflow-hidden shadow-sm">
      <div className="bg-primary/5 p-4 border-b border-border flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-sm">Live Discussion</h3>
          <p className="text-xs text-muted-foreground" role="status">
            {status === "live" ? `${roomId} room` : status === "connecting" ? "Connecting..." : "Not connected"}
          </p>
        </div>
        <span className="text-xs px-2 py-1 bg-muted rounded text-muted-foreground">{username}</span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4" aria-live="polite">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-muted-foreground">
            <p>No messages yet.</p>
            <p className="text-sm">Start the conversation!</p>
          </div>
        )}
        {messages.map((m) => {
          const isMe = !m.bot && m.userId === me
          return (
            <div key={m.id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[75%] rounded-2xl px-4 py-2 ${isMe ? "bg-orange-700 text-white rounded-br-sm" : m.bot ? "bg-slate-800 text-white rounded-bl-sm" : "bg-orange-50 text-orange-950 rounded-bl-sm"}`}>
                {!isMe && (
                  <div className="flex items-center gap-1 mb-1 text-xs font-semibold">
                    {m.bot ? <Bot className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                    {m.author}
                  </div>
                )}
                {m.bot
                  ? <div className="text-sm space-y-2 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-4 [&_ol]:pl-4 [&_pre]:overflow-x-auto [overflow-wrap:anywhere]"><ReactMarkdown>{m.message}</ReactMarkdown></div>
                  : <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{m.message}</p>}
                <p className="text-[11px] mt-1 text-right opacity-80">{clock(m.time)}</p>
              </div>
            </div>
          )
        })}
        {botTyping && <p className="text-xs text-muted-foreground">NitiBot is typing...</p>}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="p-4 bg-background border-t border-border space-y-2">
        {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
        <div className="flex gap-2">
          <input
            type="text"
            value={text}
            maxLength={2000}
            aria-label="Message"
            placeholder="Type your message... (use @nitiBot to ask AI)"
            className="min-w-0 flex-1 bg-muted/50 border border-input hover:border-primary/50 focus:border-primary rounded-lg px-4 py-2 text-sm transition-colors outline-none"
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" aria-label="Send" disabled={!text.trim() || status !== "live"} className="bg-orange-600 text-white p-2 rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
            <Send className="w-5 h-5" />
          </button>
        </div>
      </form>
    </div>
  )
}
