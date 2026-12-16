/**
 * Voice Resume Routes
 * 
 * Endpoints for the voice-based resume builder feature.
 * Uses Sarvam AI for STT, TTS, Translation, and AI structuring.
 */

const express = require("express");
const router = express.Router();
const multer = require("multer");
const voiceResumeService = require("../services/voiceResumeService");
const { INTERVIEW_STEPS, SUPPORTED_LANGUAGES } = require("../services/voiceResumeService");
const interview = require("../services/voiceInterview");
const pool = require("../config/dbConfig");

// Configure multer for audio file uploads (in-memory)
const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      "audio/webm",
      "audio/wav",
      "audio/mpeg",
      "audio/mp3",
      "audio/ogg",
      "audio/flac",
      "audio/mp4",
      "audio/aac",
      "audio/opus",
      "audio/x-wav",
      "audio/x-m4a",
      "video/webm", // Some browsers report webm audio as video/webm
    ];
    if (allowedMimes.includes(file.mimetype) || file.mimetype.startsWith("audio/")) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported audio format: ${file.mimetype}`), false);
    }
  },
});

/**
 * POST /api/voice-resume/start-session
 * 
 * Initialize a voice resume session. Returns the first question
 * and optionally TTS audio for it.
 * 
 * Body: { language?: string, enableTTS?: boolean }
 * Response: { sessionId, question, questionAudio?, languages, totalSteps }
 */
router.post("/start-session", async (req, res) => {
  try {
    const { language = "en-IN", enableTTS = false } = req.body || {};

    if (!SUPPORTED_LANGUAGES.some((l) => l.code === language)) {
      return res.status(400).json({ success: false, error: "That language is not supported." });
    }
    const aiResponse = await voiceResumeService.localQuestion(0, language);

    let questionAudio = null;
    if (enableTTS) {
      try {
        questionAudio = await voiceResumeService.textToSpeech(aiResponse, language);
      } catch (ttsErr) {
        console.warn("⚠️ TTS for first question failed:", ttsErr.message);
      }
    }

    // Generate a simple session ID
    const sessionId = `vr_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    res.json({
      success: true,
      sessionId,
      aiResponse,
      aiResponseAudio: questionAudio,
      languages: SUPPORTED_LANGUAGES,
      totalSteps: INTERVIEW_STEPS.length,
    });
  } catch (error) {
    console.error("❌ Start session error:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/voice-resume/process-audio
 *
 * One answer, spoken or typed. Body (multipart/form-data):
 *   - audio: recording, or text: typed answer
 *   - language, enableTTS
 *   - resume: JSON of what was collected so far
 *   - stepIndex, followedUp: where the conversation is
 *   - lastQuestion: the question the person answered
 *
 * Response: { originalTranscript, resume, aiResponse, aiResponseAudio, stepIndex, followedUp, done }
 */
router.post("/process-audio", audioUpload.single("audio"), async (req, res) => {
  try {
    const language = SUPPORTED_LANGUAGES.some((l) => l.code === req.body.language) ? req.body.language : "en-IN";
    const typed = String(req.body.text || "").trim().slice(0, 4000);
    if (!req.file && !typed) return res.status(400).json({ success: false, error: "Record or type an answer first." });

    let resume;
    try { resume = JSON.parse(req.body.resume || "{}"); } catch { return res.status(400).json({ success: false, error: "Invalid resume data." }); }
    const stepIndex = Math.min(Math.max(parseInt(req.body.stepIndex, 10) || 0, 0), INTERVIEW_STEPS.length - 1);
    const followedUp = req.body.followedUp === "true";

    const original = typed || String((await voiceResumeService.transcribeAudio(req.file.buffer, req.file.originalname || "recording.webm", language)).transcript || "").trim();
    if (!original) return res.status(422).json({ success: false, error: "I did not hear anything. Please try again, or type your answer." });
    const answer = language === "en-IN" ? original : (await voiceResumeService.translateText(original, language, "en-IN")).translatedText;

    const read = await interview.readAnswer({ step: INTERVIEW_STEPS[stepIndex], answer, original, resume, lastQuestion: req.body.lastQuestion });
    const turn = interview.nextTurn({ stepIndex, followedUp, answered: read.answered, followUp: read.followUp, totalSteps: INTERVIEW_STEPS.length });

    const translated = async (text) => (language === "en-IN" ? text : (await voiceResumeService.translateText(text, "en-IN", language)).translatedText);
    const aiResponse = turn.done
      ? await translated("That is everything I need. Please check your resume and save it. You can still tell me what to change.")
      : turn.say ? await translated(turn.say) : await voiceResumeService.localQuestion(turn.stepIndex, language);

    res.json({
      success: true,
      originalTranscript: original,
      resume: read.resume,
      aiResponse,
      aiResponseAudio: req.body.enableTTS === "true" ? await voiceResumeService.textToSpeech(aiResponse, language) : null,
      stepIndex: turn.stepIndex,
      followedUp: turn.followedUp,
      done: turn.done,
    });
  } catch (error) {
    if (!error.status) console.error("❌ Process answer error:", error.message);
    res.status(error.status === 422 ? 422 : 502).json({ success: false, error: error.status === 422 ? error.message : "The AI could not read that answer. Please try again." });
  }
});

/**
 * POST /api/voice-resume/save
 *
 * Store the collected resume as the user's resume. Body: { resume, replace? }
 * Answers 409 when the user already has one and did not ask to replace it.
 */
router.post("/save", async (req, res) => {
  try {
    const r = interview.cleanResume(req.body && req.body.resume);
    if (interview.isEmpty(r)) return res.status(400).json({ success: false, error: "There is nothing to save yet." });

    // One statement, so a resume uploaded at the same moment is never overwritten by accident.
    const saved = await pool.query(
      `INSERT INTO resume_info AS old (user_id, resume_source, parsed_successfully, resume_text, extracted_name, extracted_email, extracted_phone,
          extracted_location, professional_title, years_of_experience, professional_summary, technical_skills, soft_skills,
          education, experience, projects, certifications, uploaded_at)
       VALUES ($1, 'Voice resume', true, $2, $3, $4, $5, $6, $7, $8, $9, $10::text[], $11::text[], $12::jsonb, $13::jsonb, $14::jsonb, $15::text[], now())
       ON CONFLICT (user_id) DO UPDATE SET
          resume_source = EXCLUDED.resume_source, parsed_successfully = true, resume_text = EXCLUDED.resume_text,
          extracted_name = EXCLUDED.extracted_name, extracted_email = EXCLUDED.extracted_email, extracted_phone = EXCLUDED.extracted_phone,
          extracted_location = EXCLUDED.extracted_location, linkedin_url = NULL, portfolio_url = NULL,
          professional_title = EXCLUDED.professional_title, years_of_experience = EXCLUDED.years_of_experience,
          professional_summary = EXCLUDED.professional_summary, technical_skills = EXCLUDED.technical_skills, soft_skills = EXCLUDED.soft_skills,
          education = EXCLUDED.education, experience = EXCLUDED.experience, projects = EXCLUDED.projects, certifications = EXCLUDED.certifications,
          completeness_score = NULL, ats_score = NULL, strengths = NULL, improvement_areas = NULL, missing_elements = NULL, career_insights = NULL,
          uploaded_at = now(), updated_at = now()
       WHERE $16 OR old.parsed_successfully IS NOT TRUE
       RETURNING user_id`,
      [req.user.id, interview.resumeText(r), r.name || null, r.email || null, r.phone || null, r.location || null, r.title || null,
        interview.yearsOfExperience(r.experience), r.summary || null, r.technical_skills, r.soft_skills,
        JSON.stringify(r.education), JSON.stringify(r.experience), JSON.stringify(r.projects), r.certifications, req.body.replace === true]
    );
    if (!saved.rows.length) return res.status(409).json({ success: false, error: "You already have a resume.", exists: true });
    res.json({ success: true });
  } catch (error) {
    console.error("❌ Save voice resume error:", error.message);
    res.status(500).json({ success: false, error: "Could not save your resume. Please try again." });
  }
});

/**
 * POST /api/voice-resume/tts
 * 
 * Generate TTS audio for arbitrary text (e.g., re-reading a question)
 * 
 * Body: { text, language, speaker? }
 * Response: { audio } (base64-encoded)
 */
router.post("/tts", async (req, res) => {
  try {
    const { text, language = "en-IN", speaker = "ritu" } = req.body;

    if (!text) {
      return res.status(400).json({ success: false, error: "No text provided" });
    }

    const audio = await voiceResumeService.textToSpeech(text, language, speaker);

    res.json({
      success: true,
      audio,
    });
  } catch (error) {
    console.error("❌ TTS error:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/voice-resume/languages
 * 
 * Return list of supported languages
 */
router.get("/languages", (req, res) => {
  res.json({
    success: true,
    languages: SUPPORTED_LANGUAGES,
    steps: INTERVIEW_STEPS.map((s) => ({
      id: s.id,
      title: s.title,
      fields: s.fields,
    })),
  });
});

/**
 * POST /api/voice-resume/translate-question
 * 
 * Translate a question to the user's language
 * 
 * Body: { stepIndex, targetLanguage }
 */
router.post("/translate-question", async (req, res) => {
  try {
    const { stepIndex = 0, targetLanguage = "hi-IN" } = req.body;

    const question = voiceResumeService.getStepQuestion(stepIndex, "en-IN");
    if (!question) {
      return res.status(400).json({ success: false, error: "Invalid step index" });
    }

    // Check if we have a pre-translated version
    const step = INTERVIEW_STEPS[stepIndex];
    if (step.questions[targetLanguage]) {
      return res.json({
        success: true,
        translatedText: step.questions[targetLanguage],
        originalText: question.text,
      });
    }

    // Otherwise translate on-the-fly
    const translation = await voiceResumeService.translateText(
      question.text,
      "en-IN",
      targetLanguage
    );

    res.json({
      success: true,
      translatedText: translation.translatedText,
      originalText: question.text,
    });
  } catch (error) {
    console.error("❌ Translate question error:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
