const express = require("express");
const router = express.Router();
const pool = require("../config/dbConfig");
const { authenticateToken } = require("../middleware/auth");
const engine = require("../services/matchEngine");
const { scoreJob } = require("../services/matchScorer");
const { loadMatchProfile } = require("../services/profileLoader");
const roleCatalog = require("../services/roleCatalog");
const { closestRole } = require("../services/roleMatch");
const { yearsOfExperience } = require("../services/voiceInterview");
const resumeService = require("./resumeParser");

const insightJobs = new Map(); // user id -> "running", or the time after which a failed one may be tried again

/** Writes and stores the AI insights in the background, once per user at a time. Returns whether they are on their way. */
function startInsights(userId, profile) {
    const job = insightJobs.get(userId);
    if (job === "running") return true;
    if (job > Date.now()) return false;
    insightJobs.set(userId, "running");
    resumeService.generateCareerDashboard(profile).then(async (insights) => {
        await pool.query(
            `INSERT INTO resume_info (user_id, career_insights, updated_at) VALUES ($1, $2, NOW())
             ON CONFLICT (user_id) DO UPDATE SET career_insights = $2, updated_at = NOW()`,
            [userId, insights]
        );
        insightJobs.delete(userId);
    }).catch((err) => {
        console.error("Career insights failed:", err.message);
        insightJobs.set(userId, Date.now() + 5 * 60 * 1000);
        setTimeout(() => { if (insightJobs.get(userId) !== "running") insightJobs.delete(userId); }, 5 * 60 * 1000).unref();
    });
    return true;
}

/**
 * @route GET /api/recommendations/career
 * @desc Career paths ranked by an explainable fit score (skill coverage, experience, preferences)
 *       plus live market demand from stored postings when the match engine is available.
 * @access Private
 */
router.get("/career", authenticateToken, async (req, res) => {
    const userId = req.user.id;
    try {
        const profile = await loadMatchProfile(userId);
        const market = await engine.marketTrends(30).catch(() => null);

        // candidate roles: the catalogue plus anything the user said they want
        const candidates = [...roleCatalog];
        for (const role of profile.preferred_roles) {
            if (!role || candidates.some((c) => c.title.toLowerCase() === String(role).toLowerCase())) continue;
            // "Backend Engineer" and "Backend Developer" are one role: show it once, with the user's name for it.
            const near = closestRole(role, candidates, (c) => c.title);
            if (near) candidates.splice(candidates.indexOf(near), 1);
            candidates.push({ title: role, min_years: near?.min_years ?? null, skills: near?.skills || [], user_defined: true });
        }

        const recommendations = candidates.map((role) => {
            const m = scoreJob(profile, { title: role.title, skills: role.skills, min_years: role.min_years, description: "", location: "Remote" });
            // location is not meaningful for a career path; re-weight without it
            const w = { ...m.weights, location: 0 };
            const totalW = Object.values(w).reduce((a, b) => a + b, 0);
            const score = Math.round((100 * Object.entries(w).reduce((acc, [k, v]) => acc + v * m.components[k], 0)) / totalW);
            const demand = closestRole(role.title, (market?.roles || []).filter((r) => r.postings > 0), (r) => r.role);
            const reasonParts = [];
            if (m.matched_skills.length) reasonParts.push(`You already have ${m.matched_skills.slice(0, 4).join(", ")}`);
            if (m.missing_skills.length) reasonParts.push(`learn ${m.missing_skills.slice(0, 3).join(", ")} to close the gap`);
            if (role.user_defined) reasonParts.push("one of your preferred roles");
            return {
                title: role.title,
                match_score: score,
                reason: reasonParts.join("; ") || "Add skills to your profile for a more precise match",
                matched_skills: m.matched_skills,
                missing_skills: m.missing_skills,
                components: { ...m.components, location: undefined },
                market_demand: demand ? { postings_30d: demand.postings, share: demand.share, median_salary: demand.median_salary } : null,
            };
        });

        recommendations.sort((a, b) => b.match_score - a.match_score);
        res.json({
            user_id: userId,
            recommendations: recommendations.slice(0, 5),
            scoring: "skill coverage 35% + similarity 35% + preferences 10% + experience 10% (location excluded), see match_engine/app/scoring.py",
            market_source: market ? market.source : null,
        });
    } catch (err) {
        console.error("Recommendations error:", err);
        res.status(500).json({ error: "Failed to generate career recommendations" });
    }
});

/**
 * @route GET /api/recommendations/dashboard
 * @desc Get comprehensive career dashboard data for homepage
 * @access Private
 * 
 * This endpoint fulfills the problem statement requirement:
 * "AI Career Path Recommender: Suggests suitable career paths and trending roles
 *  by analyzing user skills, education, and interests, with guidance on fast-growing industries"
 */
router.get("/dashboard", authenticateToken, async (req, res) => {
    const userId = req.user.id;

    try {
        // 1. Fetch user profile data
        const userResult = await pool.query(
            `SELECT id, name, email, phone, location, age,
                    proficiency_level, preferred_work_mode, availability_timeline,
                    career_goal_short, career_goal_long, onboarding_completed
             FROM users WHERE id = $1`,
            [userId]
        );
        const user = userResult.rows[0];

        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        // 2. Fetch skills
        const skillsResult = await pool.query(
            "SELECT skill_name, skill_type, proficiency FROM skills WHERE user_id = $1",
            [userId]
        );
        const skills = skillsResult.rows;
        const technicalSkills = skills.filter(s => s.skill_type === 'technical').map(s => s.skill_name);
        const softSkills = skills.filter(s => s.skill_type === 'soft').map(s => s.skill_name);
        const allSkillNames = skills.map(s => s.skill_name);

        // 3. Fetch education
        const eduResult = await pool.query(
            "SELECT degree, major, institution, graduation_year FROM education WHERE user_id = $1",
            [userId]
        );
        const education = eduResult.rows;

        // 4. Fetch experience
        const expResult = await pool.query(
            "SELECT title, organization, description, start_date, end_date FROM experience WHERE user_id = $1 ORDER BY start_date DESC",
            [userId]
        );
        const experience = expResult.rows;

        // 5. Fetch preferences (including interests)
        const prefResult = await pool.query(
            "SELECT interests, preferred_roles, industry_preferences FROM preferences WHERE user_id = $1",
            [userId]
        );
        const preferences = prefResult.rows[0] || { interests: [], preferred_roles: [], industry_preferences: [] };

        // 6. Fetch resume info if available
        const resumeResult = await pool.query(
            `SELECT professional_title, years_of_experience, professional_summary,
                    technical_skills, soft_skills, completeness_score, ats_score,
                    career_insights, education, experience, projects, parsed_successfully
             FROM resume_info WHERE user_id = $1`,
            [userId]
        );
        // Someone without a resume can still have a row: it stores the AI insights.
        const resumeRow = resumeResult.rows[0];
        const resumeInfo = resumeRow?.parsed_successfully ? resumeRow : undefined;

        // 7. Fetch Peer Meetings
        const peerResult = await pool.query(
            "SELECT COUNT(*) as meeting_count FROM peer_meetings WHERE user_id = $1",
            [userId]
        );
        const peerMeetingsCount = parseInt(peerResult.rows[0]?.meeting_count || 0);

        // 8. Years of experience from the job dates (the resume's jobs when there is a resume)
        const jobs = resumeInfo?.experience?.length ? resumeInfo.experience
            : experience.map((e) => ({ start_date: e.start_date && new Date(e.start_date).toISOString().slice(0, 10), end_date: e.end_date ? new Date(e.end_date).toISOString().slice(0, 10) : "Present" }));
        const calculatedYearsExp = yearsOfExperience(jobs);

        // 9. Build comprehensive profile for AI analysis
        // PRIORITIZE RESUME INFO as requested
        const comprehensiveProfile = {
            title: resumeInfo?.professional_title || user.career_goal_short,
            career_goal_short: user.career_goal_short,
            proficiency_level: user.proficiency_level,
            years_of_experience: resumeInfo?.years_of_experience || calculatedYearsExp || 0,
            technical_skills: resumeInfo?.technical_skills || technicalSkills,
            soft_skills: resumeInfo?.soft_skills || softSkills,
            skills: resumeInfo ? [...(resumeInfo.technical_skills || []), ...(resumeInfo.soft_skills || [])] : allSkillNames,

            // Map education from resume_info if available, else from education table
            education: (resumeInfo && resumeInfo.education && resumeInfo.education.length > 0)
                ? resumeInfo.education.map(e => ({
                    degree: e.degree,
                    field_of_study: e.field_of_study || e.major, // Handle both keys
                    institution: e.institution,
                    graduation_year: e.graduation_year
                }))
                : education.map(e => ({
                    degree: e.degree,
                    field_of_study: e.major,
                    institution: e.institution,
                    graduation_year: e.graduation_year
                })),

            // Map experience from resume_info if available, else from experience table
            experience: (resumeInfo && resumeInfo.experience && resumeInfo.experience.length > 0)
                ? resumeInfo.experience.map(e => ({
                    title: e.title,
                    company: e.company || e.organization, // Handle both keys
                    description: e.description
                }))
                : experience.map(e => ({
                    title: e.title,
                    company: e.organization,
                    description: e.description
                })),

            interests: preferences.interests || [],
            preferred_roles: preferences.preferred_roles || [],
            industry_preferences: preferences.industry_preferences || [],
            preferred_work_mode: user.preferred_work_mode
        };

        // 10. AI goals and next steps. Writing them can take a minute, so the page gets everything else now and asks again.
        const careerDashboard = resumeRow?.career_insights?.career_trajectory?.short_term_goal ? resumeRow.career_insights : null;
        const insightsPending = !careerDashboard && startInsights(userId, comprehensiveProfile);

        // 11. Calculate profile completeness
        const profileCompleteness = calculateProfileCompleteness(user, skills, education, experience, preferences, resumeInfo, peerMeetingsCount);

        // 12. Build response
        const response = {
            user_id: userId,
            user_name: user.name,

            // Profile Overview
            profile_overview: {
                completeness_percentage: profileCompleteness.percentage,
                completeness_breakdown: profileCompleteness.breakdown,
                onboarding_completed: user.onboarding_completed,
                has_resume: !!resumeInfo,
                resume_score: resumeInfo?.ats_score || null
            },

            // AI-Generated Career Data
            career_dashboard: careerDashboard,
            insights_pending: insightsPending,

            // Quick Stats for Dashboard Cards
            quick_stats: {
                total_skills: allSkillNames.length,
                technical_skills_count: technicalSkills.length,
                years_of_experience: comprehensiveProfile.years_of_experience,
                education_count: education.length,
                experience_count: experience.length,
                current_goal: user.career_goal_short
            },

            // Last updated
            generated_at: new Date().toISOString()
        };

        res.json(response);

    } catch (err) {
        console.error("Dashboard error:", err);
        res.status(500).json({ error: "Failed to generate career dashboard" });
    }
});

/**
 * Helper: Calculate profile completeness
 */
function calculateProfileCompleteness(user, skills, education, experience, preferences, resumeInfo, peerMeetingsCount = 0) {
    const breakdown = {
        basic_info: 0,
        skills: 0,
        education: 0,
        experience: 0,
        preferences: 0,
        resume: 0,
        peer_learning: 0
    };

    // Basic info (name, email, phone, location, career goal) - max 15 points
    if (user.name) breakdown.basic_info += 3;
    if (user.email) breakdown.basic_info += 3;
    if (user.phone) breakdown.basic_info += 3;
    if (user.location) breakdown.basic_info += 3;
    if (user.career_goal_short) breakdown.basic_info += 3;

    // Skills - max 15 points
    if (skills.length >= 1) breakdown.skills += 5;
    if (skills.length >= 3) breakdown.skills += 5;
    if (skills.length >= 5) breakdown.skills += 5;

    // Education - max 10 points
    if (education.length >= 1) breakdown.education += 10;

    // Experience - max 20 points
    if (experience.length >= 1) breakdown.experience += 10;
    if (experience.length >= 2) breakdown.experience += 5;
    if (experience.length >= 3) breakdown.experience += 5;

    // Preferences/Interests - max 10 points
    if (preferences.interests && preferences.interests.length > 0) breakdown.preferences += 5;
    if (preferences.preferred_roles && preferences.preferred_roles.length > 0) breakdown.preferences += 5;

    // Resume - max 15 points
    if (resumeInfo) {
        breakdown.resume += 10;
        if (resumeInfo.ats_score && resumeInfo.ats_score >= 70) breakdown.resume += 5;
    }

    // Peer Learning - max 15 points
    if (peerMeetingsCount >= 1) breakdown.peer_learning += 10;
    if (peerMeetingsCount >= 3) breakdown.peer_learning += 5;

    const total = Object.values(breakdown).reduce((a, b) => a + b, 0);
    const percentage = Math.min(100, total);

    return {
        percentage,
        breakdown,
        max_possible: 100
    };
}

/**
 * @route GET /api/recommendations/trending
 * @desc Get just the trending roles and fast-growing industries (lighter endpoint)
 * @access Private
 */
router.get("/trending", authenticateToken, async (req, res) => {
    try {
        // Live: aggregate stored RapidAPI + Adzuna postings (match engine). Without postings there is nothing to report.
        const market = await engine.marketTrends(30).catch(() => null);
        if (market && market.total_postings > 0) {
            const rising = new Map((market.rising_skills || []).map((r) => [r.skill, r.growth_pct]));
            return res.json({
                trending_roles_2026: market.roles.filter((r) => r.postings > 0).slice(0, 5).map((r) => ({
                    title: r.role,
                    demand_level: r.share >= 0.15 ? "Very High" : r.share >= 0.08 ? "High" : "Moderate",
                    why_trending: `${r.postings} postings in the last 30 days (${Math.round(r.share * 100)}% of stored jobs)`,
                    postings_30d: r.postings,
                    share_of_postings: r.share,
                    remote_share: r.remote_share,
                    median_salary: r.median_salary,
                })),
                top_skills: market.top_skills.slice(0, 10).map((s) => ({ ...s, growth_pct: rising.get(s.skill) ?? null })),
                rising_skills: market.rising_skills,
                top_locations: market.top_locations,
                total_postings: market.total_postings,
                last_updated: new Date().toISOString(),
                source: market.source,
            });
        }

        res.status(503).json({ error: "There are no stored job postings to count yet." });

    } catch (err) {
        console.error("Trending data error:", err);
        res.status(500).json({ error: "Failed to fetch trending data" });
    }
});

module.exports = router;
