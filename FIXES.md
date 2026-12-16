# Fix log

Each task, the error it fixes, and where it stands. Update this file in the same commit as the fix.

**Status:** `Done` = fixed and tested. `Testing` = code written, not yet tested. `In progress` = being written. `To do` = not started.

## Done

### Security and privacy
| Task | Error it fixes | Main files |
|---|---|---|
| Lock the latest-resume endpoint | Visitors without a login, and users without a resume, received another user's resume | `server/routes/resume.js`, `coding.js` |
| Per-user GitHub connection | GitHub endpoints answered without a login and could use another person's stored token | `server/routes/githubRoutes.js`, `server/services/githubService.js` |
| Login and rate limits on AI endpoints | Anyone could use the AI, code-running and speech endpoints without limit | `server/server.js`, `server/middleware/rateLimit.js` |
| Server decides who wrote a chat message | Anyone could post as someone else, and a malformed message crashed every viewer | `server/services/peerChat.js` |
| Clear personal data on logout | The next person on the same browser saw the previous user's resume | `client/lib/auth-context.tsx` |
| Escape portfolio downloads | Text in a resume could run as code in the downloaded page | `client/app/portfolio-templates/page.tsx` |

### Data loss
| Task | Error it fixes | Main files |
|---|---|---|
| Close planner transactions | Moving a blocked task left a transaction open, so later saves could vanish | `server/routes/planner.js` |
| Tailor Resume returns a draft | Tailoring to one job overwrote the only saved resume | `server/routes/resume.js`, `client/app/resume-builder/page.tsx` |
| Accept larger recordings | Voice answers over 100 KB lost their content and failed | `server/server.js` |

### Coding arena and interview rooms
| Task | Error it fixes | Main files |
|---|---|---|
| Rewrite the code grader | Correct answers were marked wrong and one slow test hid the others | `server/services/codeGrader.js`, `codeValues.js` |
| Verify generated problems | Problems had wrong expected answers | `server/services/problemService.js`, `problemBank.js` |
| Rebuild the arena screen | Submit did nothing, changing language lost code, Run was off-screen on phones | `client/components/interview/CodingArena.tsx` |
| Shared rooms for 2-3 people | Players blocked each other, scores were wrong, refresh lost the session | `MOCK_INTERVIEW/backend/socket/index.js` |

### Resume display
| Task | Error it fixes | Main files |
|---|---|---|
| Read the right date fields | Dates and degree details were missing from previews and the profile | `client/components/resume-templates.tsx` |
| Second AI provider for resumes | Resume features failed whenever Gemini was overloaded | `server/routes/resumeParser.js` |
| Remove invented numbers in portfolios and tailoring | Random GitHub stars, stock photos and a made-up match score were shown as real | `client/portfolios/`, `server/routes/resumeParser.js` |

### Planner, onboarding and voice
| Task | Error it fixes | Main files |
|---|---|---|
| AI Planner page | The roadmap never appeared, dragging a task was cancelled, a new roadmap silently deleted progress, no way to move tasks on a phone | `client/app/ai-planner/page.tsx`, `client/components/ai-planner/`, `server/services/roadmapService.js`, `server/routes/planner.js` |
| Voice resume | Never passed the first question, saved nothing, spoke English in 9 of 11 languages, put fake transcripts in the resume | `server/services/voiceInterview.js`, `server/routes/voiceResume.js`, `client/app/voice-resume/page.tsx` |
| System design interviewer | The AI interviewer never replied because the server had no handlers for it | `server/services/systemDesignInterview.js` |
| Onboarding | Saved category names as skills, showed a blank "Step 5 of 4" after a reload, forgot the chosen role | `client/app/journey/page.tsx`, `server/routes/onboarding.js` |
| Language switcher | Could not return to English, blocked the page for up to 33 seconds, translated the same text again on every page, headings cut off Hindi letters | `client/lib/language-context.tsx`, `server/routes/translateBatch.js` |
| Quicker AI for conversations | Voice resume answers took 12 to 26 seconds; now usually 2 to 6 | `server/services/llmText.js` (`fast`) |
| Peer meetings | Creating a meeting led to a site that no longer exists | `server/routes/peer-meetings.js`, `client/app/peer-learn/page.tsx` |

### Resumes
| Task | Error it fixes | Main files |
|---|---|---|
| LaTeX export | The downloaded file contained JSON | `server/services/latex.js` |
| Word resumes | DOCX was offered but always failed. Old `.doc` files are no longer offered | `server/services/docx.js`, `server/routes/resume.js` |
| Resume scores | A failed AI analysis was stored as a real 50/50 score | `server/routes/resume.js` |
| Resume editor | The AI was encouraged to invent numbers | `server/routes/resumeParser.js` |
| Years of experience | Stored as 0 when the AI did not state them; now counted from the job dates | `server/routes/resume.js`, `recommendations.js` |
| Empty resume rows | Opening the dashboard without a resume created an empty one, so the app treated the user as having a resume | `server/routes/recommendations.js`, `users.js` |
| Old advice after a new upload | Career advice written for the previous resume stayed | `server/routes/resume.js` |

### Jobs and career advice
| Task | Error it fixes | Main files |
|---|---|---|
| Career agent | Saved a job nobody asked it to save, and skill gaps mixed in other roles | `match_engine/app/agent.py` |
| Job tracker | Applying to a saved job left it marked "saved"; a failed save was silent | `server/routes/jobs.js`, `client/app/linkedin-jobs/page.tsx` |
| Career recommendations | Showed another role's postings and salary, and the same role under two names | `server/services/roleMatch.js`, `server/routes/recommendations.js` |
| Remote-only preference | Barely changed the job ranking | `match_engine/app/scoring.py`, `retrieval.py`, `server/services/matchScorer.js` |
| Fake sample jobs | Four invented jobs with invented LinkedIn links appeared as real ones when no jobs were found | `server/routes/jobs.js` |
| Dashboard speed | One slow AI call held the whole page for over 20 seconds and ran twice. Goals are now written in the background | `server/routes/recommendations.js`, `client/app/dashboard/page.tsx` |
| Opportunities page | Match scores, salaries and growth rates were written by the AI; now calculated from skills and stored postings | `client/app/opportunities/page.tsx` |

### Pages and navigation
| Task | Error it fixes | Main files |
|---|---|---|
| Placeholder pages | 15 pages under `/insights`, `/career-persona`, `/skill-gap`, `/learning`, `/career-intelligence`, `/resume` and `/journey/*` showed invented data. Removed; the addresses redirect to the real pages | `client/next.config.mjs` |
| Dashboard, job market, language score, template choice | Hardcoded numbers, "29 / 20", the selected template was not saved | `client/app/dashboard/page.tsx`, `job-trends/page.tsx`, `server/routes/languageEval.js`, `client/app/portfolio-templates/page.tsx` |
| Navigation | No links between 768 and 1279 px, dead links, Google buttons that did nothing | `client/components/dynamic-navbar.tsx`, `Footer.tsx`, `LandingNavbar.tsx`, `client/app/auth/page.tsx` |
| Type errors | 34 old TypeScript errors in the client | `client/` |
| Database schema file | `resume_info.template_layouts` was missing from `schema.sql`. Older databases: run `node server/scripts/add_template_layouts.js` once | `server/schema/schema.sql` |

## Not checked yet
| Part | Why |
|---|---|
| Speaking into a microphone (voice resume, system design) | The test browser blocks the microphone. Typed answers and the spoken replies were tested |
| Remembering the selected portfolio template | Written, but not clicked through |
| LaTeX file in a LaTeX program | The text was checked; it was not turned into a PDF |

## Not part of this work
- The 3D voice interview is being set up separately, including its answer field mismatch.
- Interview rooms live in memory, so a server restart ends them.
