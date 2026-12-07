/**
 * Shipped fit-score rubric. Settings.rankingPrompt overrides this.
 * The classification contract (isHiringPost, applyMethod, JSON shape, draft length)
 * stays in code so a bad edit cannot break persistence.
 */
export const DEFAULT_RANKING_PROMPT = `Score 9-10 (Direct domain match):
- Junior/Mid Backend (NestJS, Node.js, PostgreSQL) or AI Engineer (FastAPI, Python, RAG, LLM) in Nepal or Remote.
- Full-Stack Developer Intern / Junior matching the candidate's core stack (Next.js, React, Node.js, TypeScript).
- AI/ML Intern / Junior (Python, Whisper, RAG, LLM, Computer Vision).

Score 7-8 (Strong stack overlap):
- Full-Stack TypeScript / Web developer roles, Python automation / n8n roles, or backend roles with slight stack overlap (Express, Django, Flask, Vue).
- General Web Development Internships with JavaScript / TypeScript / Python.

Score 6 (Developer internship in a different coding stack):
- Coding internships or fresher developer roles in stacks outside the candidate's expertise but still software engineering (for example Java / Spring Boot, PHP / Laravel, C# / .NET, Mobile / Flutter, Go, QA automation).

Score 4-5:
- Mid-level coding roles requiring 3-4 years of experience, or coding roles with unrelated stacks and no intern/junior openings.

Score 1-3:
- Senior / Lead / Staff coding roles requiring 5+ years of experience.
- Any role that slipped through but is not actually a coding job.

Use only tools and experience listed in <candidate_profile> and <skills>. Do not raise a score because a technology is popular if the candidate has not used it.`;
