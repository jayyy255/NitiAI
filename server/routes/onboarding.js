const express = require("express");
const router = express.Router();
const pool = require("../config/dbConfig");
const { authenticateToken } = require("../middleware/auth");
const axios = require("axios");
const multer = require("multer");
const FormData = require("form-data");

const upload = multer({ storage: multer.memoryStorage() });

/**
 * @route POST /api/onboarding/basic-info
 * @desc Step 1: Basic Info (name, phone, age, gender, location)
 * @access Private
 */
router.post("/basic-info", authenticateToken, async (req, res) => {
    const { name, phone, age, gender, location, native_language } = req.body;

    if (!name) {
        return res.status(400).json({ error: "Name is required" });
    }

    try {
        const client = await pool.connect();
        try {
            await client.query("BEGIN");

            // Ensure native_language column exists
            await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS native_language VARCHAR(50) DEFAULT 'hi-IN'`);

            // Update users table
            await client.query(
                `UPDATE users SET 
          name = $1,
          phone = $2,
          location = $3,
          age = $4,
          native_language = COALESCE($5, native_language, 'hi-IN'),
          onboarding_step = 1,
          updated_at = now()
        WHERE id = $6`,
                [name, phone, location, age, native_language, req.user.id]
            );

            // Update optional_profile table for gender
            if (gender) {
                await client.query(
                    `INSERT INTO optional_profile (user_id, gender) 
           VALUES ($1, $2) 
           ON CONFLICT (user_id) DO UPDATE SET gender = EXCLUDED.gender`,
                    [req.user.id, gender]
                );
            }

            await client.query("COMMIT");
            res.json({
                message: "Page 1 completed",
                next_step: 2
            });
        } catch (err) {
            await client.query("ROLLBACK");
            throw err;
        } finally {
            client.release();
        }
    } catch (err) {
        console.error("Onboarding Pg1 error:", err);
        res.status(500).json({ error: "Failed to save Page 1 data" });
    }
});

/**
 * @route POST /api/onboarding/career-goals
 * @desc Step 2: Career Info (role, current status, experience)
 * @access Private
 */
router.post("/career-goals", authenticateToken, async (req, res) => {
    const { role, status, experience } = req.body;

    if (!role) {
        return res.status(400).json({ error: "Role is required" });
    }

    // Map frontend experience levels to database proficiency levels
    const experienceToProficiency = {
        'beginner': 'beginner',
        'junior': 'beginner',
        'mid': 'intermediate',
        'senior': 'advanced',
        'expert': 'advanced'
    };

    const proficiency = experience ? experienceToProficiency[experience] || null : null;

    try {
        await pool.query(
            `UPDATE users SET 
        career_goal_short = $1,
        proficiency_level = COALESCE($2, proficiency_level),
        availability_timeline = COALESCE($3, availability_timeline),
        onboarding_step = $5,
        updated_at = now()
      WHERE id = $4`,
            [String(role).trim().slice(0, 120), proficiency, status || null, req.user.id, experience ? 3 : 2]
        );

        res.json({ message: "Page 2 completed", next_step: 3 });
    } catch (err) {
        console.error("Onboarding Pg2 error:", err);
        res.status(500).json({ error: "Failed to save Page 2 data" });
    }
});

/**
 * @route POST /api/onboarding/skills
 * @desc Step 3: Skills (blind entry)
 * @access Private
 */
router.post("/skills", authenticateToken, async (req, res) => {
    const { skills } = req.body;

    if (!skills) {
        return res.status(400).json({ error: "Skills are required" });
    }

    const skillsArray = (Array.isArray(skills) ? skills : [skills])
        .filter((s) => typeof s === "string" && s.trim()).map((s) => s.trim().slice(0, 80))
        .filter((s, i, all) => all.findIndex((x) => x.toLowerCase() === s.toLowerCase()) === i).slice(0, 50);

    try {
        const client = await pool.connect();
        try {
            await client.query("BEGIN");

            // Going through this step twice must not list a skill twice.
            await client.query(
                `INSERT INTO skills (user_id, skill_name, skill_type)
                 SELECT $1::uuid, s, 'technical' FROM unnest($2::text[]) s
                 WHERE NOT EXISTS (SELECT 1 FROM skills WHERE user_id = $1::uuid AND lower(skill_name) = lower(s))`,
                [req.user.id, skillsArray]
            );

            // Mark onboarding as completed
            await client.query(
                "UPDATE users SET onboarding_completed = true, onboarding_step = 4 WHERE id = $1",
                [req.user.id]
            );

            await client.query("COMMIT");
            res.json({ message: "Onboarding completed successfully" });
        } catch (err) {
            await client.query("ROLLBACK");
            throw err;
        } finally {
            client.release();
        }
    } catch (err) {
        console.error("Onboarding Pg3 error:", err);
        res.status(500).json({ error: "Failed to save Page 3 data" });
    }
});

/**
 * @route POST /api/onboarding/resume
 * @desc Step 4: Resume upload (redirects to comprehensive parser)
 * @access Private
 * @deprecated Use /api/resume/upload instead for full AI-powered parsing
 */
router.post("/resume", authenticateToken, upload.single("resume"), async (req, res) => {
    // This endpoint now serves as a simple wrapper
    // The actual parsing is done in /api/resume/upload
    res.json({
        message: "Please use /api/resume/upload for comprehensive resume parsing",
        redirect: "/api/resume/upload",
        note: "The new endpoint provides AI-powered parsing with career insights and recommendations"
    });
});

module.exports = router;
