const express = require("express")
const app = express()
const cookieParser = require("cookie-parser")
const cors = require("cors")

require("dotenv").config()
const { authenticateToken, optionalAuth } = require("./middleware/auth")
const { rateLimit } = require("./middleware/rateLimit")

app.set("trust proxy", 1) // the host's proxy sits in front; needed for per-address limits
// Every AI or code-running endpoint costs money or CPU, so these need a signed-in user.
const aiAccess = [authenticateToken, rateLimit({ max: 30 })]

// CORS configuration - allow frontend to communicate with backend
const allowedOrigins = [
    "http://localhost:3000",
    "https://singularity-skill-sphere-hacksync.vercel.app",
    "http://localhost:3001",
    process.env.FRONTEND_URL
].filter((origin, index, self) => origin && self.indexOf(origin) === index);

const corsOptions = {
    origin: allowedOrigins,
    credentials: true, // Allow cookies to be sent
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
}
// Middleware
app.use(cors(corsOptions))
app.use(cookieParser())
app.use(express.urlencoded({ extended: false }))
// Recordings arrive as base64, so this one route (signed-in users only) accepts larger bodies.
app.use("/api/language-eval/speech-to-text", authenticateToken, express.json({ limit: "15mb" }))
app.use(express.json({ limit: "1mb" }))

// Catch malformed JSON
app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        console.error(`❌ JSON Syntax Error: ${err.message}`);
        return res.status(400).json({
            error: "Malformed JSON request",
            details: err.message
        });
    }
    if (err.type === "entity.too.large") return res.status(413).json({ error: "This request is too large." });
    next(err);
});

// Routes
app.use("/api/users", require("./routes/users"))
app.use("/api/jobs", require("./routes/jobs"))
app.use("/api/onboarding", require("./routes/onboarding"))
app.use("/api/profile", require("./routes/profile"))
app.use("/api/recommendations", require("./routes/recommendations"))
app.use("/api/skills", require("./routes/skills"))
app.use("/api/resume", require("./routes/resume"))
app.use("/api/planner", require("./routes/planner"))
app.use("/api/execute", authenticateToken, rateLimit({ max: 20 }), require("./routes/execute"))
// The language switcher also works on public pages, so it is limited by address and size instead.
app.post("/api/sarvam/translate-batch", optionalAuth, rateLimit({ max: 40 }), require("./routes/translateBatch"))
app.use("/api/sarvam", aiAccess, require("./routes/sarvamRoutes"))
app.use("/api/github", require("./routes/githubRoutes"))
app.use("/api/system-design", aiAccess, require("./routes/systemDesign"))
app.use("/api/coding", aiAccess, require("./routes/coding"))
app.use("/api/language-eval", aiAccess, require("./routes/languageEval"))
app.use("/api/peer-meetings", require("./routes/peer-meetings"))
app.use("/api/voice-resume", aiAccess, require("./routes/voiceResume"))
app.use("/api/match", require("./routes/match"))
app.use("/api/agent", require("./routes/agent"))
app.use("/api/events", require("./routes/events"))
app.use("/api/market", require("./routes/market"))
app.use("/api/metrics", require("./routes/metrics"))


// Health check endpoint
app.get("/", (req, res) => {
    res.json({
        message: "HackSync API Server",
        version: "1.0.0",
        status: "running"
    })
})

// 404 handler
app.use((req, res) => {
    res.status(404).json({ error: "Route not found" })
})

// Error handler
app.use((err, req, res, next) => {
    console.error(err.stack)
    res.status(500).json({ error: "Internal server error" })
})

const http = require("http")
const { Server } = require("socket.io")

const server = http.createServer(app)
const io = new Server(server, {
    cors: {
        origin: allowedOrigins,
        methods: ["GET", "POST"],
    },
})

require("./services/peerChat").attach(io)
require("./services/systemDesignInterview").attach(io)

const PORT = process.env.PORT || 5555
server.listen(PORT, async () => {
  console.log(`🚀 API Server running on port ${PORT}`)

  // Pre-warm the DB pool. pg needs ~200-500ms after process start
  // to establish the first TCP connection. We retry with backoff so that
  // the auth middleware never hits a cold-pool race on the first request.
  const pool = require("./config/dbConfig")
  const delays = [500, 1500, 3000]           // ms between retries
  let connected = false

  for (let i = 0; i < delays.length; i++) {
    await new Promise((r) => setTimeout(r, delays[i]))
    try {
      await pool.healthCheck()
      console.log("✅ Database connected")
      connected = true
      break
    } catch (err) {
      // AggregateError (ETIMEDOUT) has empty .message — extract detail from .errors
      const detail = err?.errors?.map((e) => e.message).join("; ") || err?.message || String(err)
      if (i < delays.length - 1) {
        console.warn(`⚠️  DB warm-up attempt ${i + 1} failed, retrying… (${detail})`)
      } else {
        console.warn(`⚠️  DB warm-up failed after ${delays.length} tries (${detail}) — will retry on first request`)
      }
    }
  }
})


