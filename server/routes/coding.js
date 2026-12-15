const express = require("express");
const router = express.Router();
const sarvamService = require("../services/sarvamService");
const pool = require("../config/dbConfig");
const { authenticateToken, optionalAuth } = require("../middleware/auth");
const { generateProblems } = require("../services/problemService");
const { codingHelp } = require("../services/llmText");

/**
 * @route POST /api/coding/generate
 * @desc Generate famous LeetCode questions tailored to candidate's level, resume, and career goals.
 * @access Public / OptionalAuth
 */
router.post("/generate", optionalAuth, async (req, res) => {
    try {
        const { domain = "DSA", difficulty = "Medium", topic = "General" } = req.body;
        let userId = req.user?.id;
        let candidateProfile = "Candidate Level: Intermediate. Stack: General Engineering.";

        // Fetch candidate profile & roadmap from DB
        try {
            let userExtra = {};
            if (userId) {
                const userRes = await pool.query(
                    `SELECT proficiency_level, career_goal_short, career_goal_long FROM users WHERE id = $1`,
                    [userId]
                );
                if (userRes.rows.length > 0) userExtra = userRes.rows[0];
            }

            // Anonymous callers get a generic profile, never another user's resume.
            const resumeRes = userId
                ? await pool.query(
                    `SELECT professional_title, technical_skills, professional_summary FROM resume_info WHERE user_id = $1`,
                    [userId]
                )
                : { rows: [] };

            if (resumeRes.rows.length > 0) {
                const r = resumeRes.rows[0];
                candidateProfile = `
Candidate Level: ${userExtra.proficiency_level || 'Intermediate'}
Title: ${r.professional_title || 'Software Engineer'}
Skills: ${Array.isArray(r.technical_skills) ? r.technical_skills.join(', ') : r.technical_skills || ''}
Career Goal: ${userExtra.career_goal_short || 'Fullstack & Systems Engineering'}
Summary: ${r.professional_summary || ''}
`.trim();
            }
        } catch (dbErr) {
            console.warn("DB user profile lookup for coding generator skipped:", dbErr.message);
        }

        const topics = { "Full-Stack": "backend and API logic", "System Architecture": "caching, queues or rate limiting" };
        const questions = await generateProblems({
            count: 2,
            difficulty,
            topic: topic && topic !== "General" ? topic : topics[domain] || "data structures and algorithms",
            profile: candidateProfile,
            executionUrl: process.env.EXECUTION_API_URL || "http://localhost:2000/api/v2/execute",
        });
        res.json({ questions });
    } catch (error) {
        console.error("Error generating coding questions:", error.message);
        res.status(500).json({ error: "Could not load coding problems. Please try again." });
    }
});

/**
 * @route POST /api/coding/assist
 * @desc Hints (or, with mode "reveal", the solution) for a coding problem
 */
router.post("/assist", authenticateToken, async (req, res) => {
    try {
        res.json({ reply: await codingHelp(req.body || {}) });
    } catch (err) {
        res.status(err.status || 503).json({ error: err.status ? err.message : "The assistant is busy right now. Please try again in a moment." });
    }
});

module.exports = router;
