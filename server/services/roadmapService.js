const { completeText } = require("./llmText");

const CATEGORIES = ["learning", "project", "practice", "reading"];
const PRIORITIES = ["low", "medium", "high", "critical"];
const DIFFICULTIES = ["beginner", "intermediate", "advanced"];

const text = (v, max) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, max) : "");
const oneOf = (v, allowed, fallback) => (allowed.includes(String(v).toLowerCase()) ? String(v).toLowerCase() : fallback);
const whole = (v, min, max, fallback) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= min ? Math.min(n, max) : fallback;
};

/**
 * Make an AI roadmap safe to store: every row has a title, values the database accepts,
 * and prerequisites that point to an earlier task. Returns null when nothing usable is left.
 */
function normalizeRoadmap(raw, goal = "Software Engineer") {
    if (!raw || !Array.isArray(raw.milestones)) return null;
    const milestones = [];
    const newIndex = new Map(); // the AI's task number -> ours, as unusable tasks are dropped
    let seen = 0, kept = 0;
    for (const m of raw.milestones.slice(0, 8)) {
        const tasks = [];
        for (const t of Array.isArray(m && m.tasks) ? m.tasks.slice(0, 10) : []) {
            const original = seen++;
            const description = text(t && t.description, 1000);
            const title = text(t && (t.title || t.name), 200) || description.split(/[.\n]/)[0].slice(0, 100);
            if (!title) continue;
            const prerequisites = (Array.isArray(t.prerequisite_task_indices) ? t.prerequisite_task_indices : [])
                .map((i) => newIndex.get(Number(i))).filter((i) => i !== undefined);
            newIndex.set(original, kept++);
            tasks.push({
                title, description,
                category: oneOf(t.category, CATEGORIES, "learning"),
                priority: oneOf(t.priority, PRIORITIES, "medium"),
                difficulty: oneOf(t.difficulty, DIFFICULTIES, "beginner"),
                estimated_hours: whole(t.estimated_hours, 1, 400, 5),
                deadline_days_from_start: whole(t.deadline_days_from_start, 1, 730, null),
                sequence_order: kept,
                resources: (Array.isArray(t.resources) ? t.resources : []).filter((r) => typeof r === "string").slice(0, 5).map((r) => r.slice(0, 500)),
                prerequisite_task_indices: [...new Set(prerequisites)],
            });
        }
        if (!tasks.length) continue;
        milestones.push({
            title: text(m.title || m.name, 200) || `Step ${milestones.length + 1}`,
            description: text(m.description, 1000),
            sequence_order: milestones.length + 1,
            tasks,
        });
    }
    if (!milestones.length) return null;
    return {
        title: text(raw.title, 200) || `Your path to ${text(goal, 100) || "Software Engineer"}`,
        description: text(raw.description, 1000),
        estimated_total_hours: milestones.flatMap((m) => m.tasks).reduce((sum, t) => sum + t.estimated_hours, 0),
        milestones,
    };
}

/**
 * Generate personalized career roadmap based on user profile
 * @param {Object} userProfile - User's career data
 * @returns {Object} Generated roadmap with milestones and tasks
 */
async function generateRoadmap(userProfile) {
    const { career_goal, proficiency_level, skills, experience_years } = userProfile;

    const prompt = `You are an expert career coach creating a personalized learning roadmap.

USER PROFILE:
- Career Goal: ${career_goal || 'Software Engineer'}
- Current Level: ${proficiency_level || 'beginner'}
- Current Skills: ${skills && skills.length > 0 ? skills.join(', ') : 'None specified'}
- Experience: ${experience_years || 0} years

TASK:
Create a comprehensive learning roadmap with 3-4 major milestones, each containing 3-5 actionable tasks.
The roadmap should be tailored to the user's current level and help them achieve their career goal.

REQUIREMENTS:
- Milestones should be sequential and build upon each other
- Tasks should be specific, measurable, and achievable
- Include realistic time estimates (in hours)
- Assign appropriate difficulty levels based on user's proficiency
- Create logical dependencies between tasks
- Include a mix of learning, projects, and practice tasks

OUTPUT FORMAT (JSON):
{
  "title": "Clear, motivating roadmap title",
  "description": "Brief overview of the roadmap",
  "estimated_total_hours": 120,
  "milestones": [
    {
      "title": "Milestone title",
      "description": "What this phase achieves",
      "sequence_order": 1,
      "tasks": [
        {
          "title": "Task title",
          "description": "Detailed description",
          "category": "learning|project|practice|reading",
          "priority": "low|medium|high|critical",
          "difficulty": "beginner|intermediate|advanced",
          "estimated_hours": 10,
          "deadline_days_from_start": 7,
          "sequence_order": 1,
          "resources": ["url1", "url2"],
          "prerequisite_task_indices": [0, 1]
        }
      ]
    }
  ]
}

Generate the roadmap now:`;

    try {
        return await completeText({
            system: "You are an AI career planner. Number tasks from 0 across the whole roadmap for prerequisite_task_indices.",
            messages: [{ role: "user", content: prompt }],
            json: true,
            accept: (reply) => normalizeRoadmap(JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1)), career_goal),
        });
    } catch (error) {
        console.warn("AI roadmap unavailable, using the built-in one:", error.message);
        return { ...normalizeRoadmap(generateFallbackRoadmap(userProfile), career_goal), source: "template" };
    }
}

/**
 * Fallback roadmap generator if AI fails
 */
function generateFallbackRoadmap(userProfile) {
    const { career_goal, proficiency_level } = userProfile;
    const goal = career_goal || "Software Engineer";
    const level = proficiency_level || "beginner";

    const roadmaps = {
        beginner: {
            title: `${goal} - Beginner to Proficient Path`,
            description: "Build strong fundamentals and create your first projects",
            estimated_total_hours: 200,
            milestones: [
                {
                    title: "Programming Fundamentals",
                    description: "Master core programming concepts",
                    sequence_order: 1,
                    tasks: [
                        {
                            title: "Complete Programming Basics Course",
                            description: "Learn variables, loops, conditions, functions",
                            category: "learning",
                            priority: "high",
                            difficulty: "beginner",
                            estimated_hours: 40,
                            deadline_days_from_start: 14,
                            sequence_order: 1,
                            resources: ["https://www.codecademy.com", "https://www.freecodecamp.org"],
                            prerequisite_task_indices: []
                        },
                        {
                            title: "Build 3 Simple Projects",
                            description: "Calculator, To-Do List, Weather App",
                            category: "project",
                            priority: "high",
                            difficulty: "beginner",
                            estimated_hours: 30,
                            deadline_days_from_start: 21,
                            sequence_order: 2,
                            resources: [],
                            prerequisite_task_indices: [0]
                        },
                        {
                            title: "Learn Git & GitHub",
                            description: "Version control basics and collaboration",
                            category: "learning",
                            priority: "medium",
                            difficulty: "beginner",
                            estimated_hours: 10,
                            deadline_days_from_start: 21,
                            sequence_order: 3,
                            resources: ["https://www.github.com"],
                            prerequisite_task_indices: []
                        }
                    ]
                },
                {
                    title: "Data Structures & Algorithms",
                    description: "Essential problem-solving skills",
                    sequence_order: 2,
                    tasks: [
                        {
                            title: "Study Arrays, Strings, Hash Maps",
                            description: "Master basic data structures",
                            category: "learning",
                            priority: "high",
                            difficulty: "intermediate",
                            estimated_hours: 25,
                            deadline_days_from_start: 35,
                            sequence_order: 1,
                            resources: ["https://leetcode.com"],
                            prerequisite_task_indices: [0, 1]
                        },
                        {
                            title: "Solve 50 Easy LeetCode Problems",
                            description: "Practice algorithmic thinking",
                            category: "practice",
                            priority: "high",
                            difficulty: "intermediate",
                            estimated_hours: 40,
                            deadline_days_from_start: 50,
                            sequence_order: 2,
                            resources: ["https://leetcode.com"],
                            prerequisite_task_indices: [3]
                        }
                    ]
                },
                {
                    title: "Portfolio Projects",
                    description: "Build impressive projects for your resume",
                    sequence_order: 3,
                    tasks: [
                        {
                            title: "Build Full-Stack Web Application",
                            description: "Create a complete web app with frontend and backend",
                            category: "project",
                            priority: "critical",
                            difficulty: "intermediate",
                            estimated_hours: 50,
                            deadline_days_from_start: 70,
                            sequence_order: 1,
                            resources: [],
                            prerequisite_task_indices: [1, 4]
                        },
                        {
                            title: "Deploy to Production",
                            description: "Learn deployment with Vercel/Heroku",
                            category: "learning",
                            priority: "high",
                            difficulty: "intermediate",
                            estimated_hours: 5,
                            deadline_days_from_start: 75,
                            sequence_order: 2,
                            resources: [],
                            prerequisite_task_indices: [5]
                        }
                    ]
                }
            ]
        },
        intermediate: {
            title: `${goal} - Intermediate to Advanced Path`,
            description: "Level up your skills with advanced concepts",
            estimated_total_hours: 180,
            milestones: [
                {
                    title: "Advanced Concepts & Architecture",
                    description: "Master system design and architecture patterns",
                    sequence_order: 1,
                    tasks: [
                        {
                            title: "Study System Design Fundamentals",
                            description: "Load balancing, caching, databases, scalability",
                            category: "learning",
                            priority: "high",
                            difficulty: "advanced",
                            estimated_hours: 30,
                            deadline_days_from_start: 20,
                            sequence_order: 1,
                            resources: ["https://github.com/donnemartin/system-design-primer"],
                            prerequisite_task_indices: []
                        },
                        {
                            title: "Build Microservices Application",
                            description: "Create app with multiple services",
                            category: "project",
                            priority: "high",
                            difficulty: "advanced",
                            estimated_hours: 60,
                            deadline_days_from_start: 40,
                            sequence_order: 2,
                            resources: [],
                            prerequisite_task_indices: [0]
                        }
                    ]
                },
                {
                    title: "Interview Preparation",
                    description: "Prepare for senior-level interviews",
                    sequence_order: 2,
                    tasks: [
                        {
                            title: "Solve 100 Medium LeetCode Problems",
                            description: "Advanced algorithmic problem solving",
                            category: "practice",
                            priority: "critical",
                            difficulty: "advanced",
                            estimated_hours: 80,
                            deadline_days_from_start: 70,
                            sequence_order: 1,
                            resources: ["https://leetcode.com"],
                            prerequisite_task_indices: []
                        },
                        {
                            title: "Practice Mock Interviews",
                            description: "10 mock technical interviews",
                            category: "practice",
                            priority: "high",
                            difficulty: "advanced",
                            estimated_hours: 10,
                            deadline_days_from_start: 75,
                            sequence_order: 2,
                            resources: [],
                            prerequisite_task_indices: [2]
                        }
                    ]
                }
            ]
        },
        advanced: {
            title: `${goal} - Expert Mastery Path`,
            description: "Become a thought leader in your domain",
            estimated_total_hours: 150,
            milestones: [
                {
                    title: "Specialization & Expertise",
                    description: "Deep dive into specialized areas",
                    sequence_order: 1,
                    tasks: [
                        {
                            title: "Master Advanced Framework/Technology",
                            description: "Become expert in cutting-edge tech",
                            category: "learning",
                            priority: "high",
                            difficulty: "advanced",
                            estimated_hours: 50,
                            deadline_days_from_start: 30,
                            sequence_order: 1,
                            resources: [],
                            prerequisite_task_indices: []
                        },
                        {
                            title: "Contribute to Open Source",
                            description: "Make significant contributions to major projects",
                            category: "project",
                            priority: "high",
                            difficulty: "advanced",
                            estimated_hours: 40,
                            deadline_days_from_start: 50,
                            sequence_order: 2,
                            resources: ["https://github.com"],
                            prerequisite_task_indices: [0]
                        }
                    ]
                },
                {
                    title: "Leadership & Influence",
                    description: "Build your professional brand",
                    sequence_order: 2,
                    tasks: [
                        {
                            title: "Write Technical Blog Series",
                            description: "Share knowledge through 10 blog posts",
                            category: "project",
                            priority: "medium",
                            difficulty: "intermediate",
                            estimated_hours: 30,
                            deadline_days_from_start: 60,
                            sequence_order: 1,
                            resources: [],
                            prerequisite_task_indices: []
                        },
                        {
                            title: "Speak at Tech Conference/Meetup",
                            description: "Present your expertise publicly",
                            category: "project",
                            priority: "medium",
                            difficulty: "advanced",
                            estimated_hours: 30,
                            deadline_days_from_start: 75,
                            sequence_order: 2,
                            resources: [],
                            prerequisite_task_indices: [2]
                        }
                    ]
                }
            ]
        }
    };

    return roadmaps[level] || roadmaps.beginner;
}

module.exports = {
    generateRoadmap,
    normalizeRoadmap
};
