<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Engineering log

## 2026-09-15 — final Claude Impact Labs hackathon pass

### Morning baseline and audit

- Confirmed the release target as `https://github.com/rasesh13/bhashahire`, branch `main`, at baseline commit `e966e5e`.
- Installed the locked dependencies and confirmed the untouched baseline passed lint and a Next.js production build.
- Audited the seeker journey from intake through profile, matching, opportunity detail, resume, interview, completion, and counsellor views.
- Found and traced the most visible integrity bug: ordinary voice intake merged sparse extraction into the default Rahul fixture, so a real recording could incorrectly open Rahul Verma's profile.
- Identified additional release gaps: placeholder LLM labels, duplicate matching behavior, fake interview feedback, generic Hindi PDF content, unverified/fake snapshot mixing, forced OAuth for seekers, weak CSV validation, no automated tests/CI, and incomplete provider/deployment documentation.

### Profile and AI implementation

- Added the official Anthropic TypeScript SDK behind `ANTHROPIC_API_KEY` plus an explicit `ANTHROPIC_MODEL`; no model name or API secret is hardcoded.
- Added strict JSON extraction and Zod validation. Invalid, unavailable, or unconfigured Claude output falls back to the conservative deterministic path and the UI reports the actual provider.
- Rebuilt Hindi/English/Hinglish profile extraction around an evidence-backed `UserProfile`, with skill excerpts, confidence, uncertain fields, confirmed absences, contact consent, and separate practical versus formal experience.
- Removed the implicit demo-person merge. Ordinary voice or typed input now creates a fresh candidate; Rahul, Pooja, and Imran can be loaded only through an explicit demo action.
- Added a deterministic, top-match-aware clarification selector. Claude may improve only the English/Hindi wording; it cannot select or alter the field, answer choices, or eligibility rule.

### Matching and source integrity

- Consolidated matching into one canonical engine shared by the API and frontend adapter.
- Implemented explicit `met`, `missing`, and `unknown` status for education, trade, certificates, formal experience, skills, age, location/travel, shift, start date, and other objective conditions.
- Made eligibility fail closed: any missing hard rule is `not_eligible`; any unknown hard rule is `needs_confirmation`; only all-met results are `eligible`.
- Kept relevance percentage separate from eligibility and excluded caste, religion, gender, and other protected traits from the profile schema and ranking.
- Hardened CSV parsing for empty input, malformed quoting, duplicate/missing headers, wrong column counts, numbers, booleans, record kinds, and source URLs.
- Replaced the snapshot with 20 dated, verified DRDO official-notice trade records plus 8 visibly labelled demo opportunities, and 10 verified NCVT ITI course rows plus 4 demo course rows.
- Added per-record portal, source identifier, identifier kind, snapshot date, record kind, and clickable source URL in the UI. No row is described as live data.

### Voice, interview, and bilingual experience

- Kept browser `MediaRecorder` capture and browser speech recognition, with an editable candidate-reviewed transcript.
- Added an optional, transient server transcription fallback using an explicitly configured OpenAI transcription model. BhashaHire does not persist the audio.
- Replaced static interview behavior with exactly five questions grounded in the selected role, candidate profile, and deterministic eligibility context.
- Added a dedicated `English / हिंदी` interview toggle that switches questions, model answers, what-is-checked text, tips, controls, and evaluation feedback.
- Added real spoken or typed candidate answers and server-side evaluation. Feedback is bilingual and limited to answer content; it never evaluates accent, emotion, personality, or vocal confidence.
- Reworked PDF and on-screen resume content so English and Hindi sections carry the candidate's actual education, certificates, skills, availability, and practical/formal experience rather than generic Hindi filler.

### Access, privacy, operations, and release engineering

- Added a credential-free guest job-seeker path while retaining signed Google OAuth sessions for authenticated/counsellor workflows.
- Added file type, extension, size, authentication, origin, JSON-size, and per-IP rate-limit controls around mutable or costly routes.
- Expanded `/api/health` with safe verified/demo snapshot counts and boolean Claude/transcription configuration status; it never returns secret values.
- Updated the split Vercel/Render environment contract, `render.yaml`, `.env.example`, provenance documentation, and the credential-free judge flow in `DEMO.md`.
- Added Vitest, TypeScript checking, and GitHub Actions gates for install, lint, typecheck, tests, and production build.
- Added ten high-value tests covering verified/demo snapshot counts, strict CSV/Claude failures, hard-rule eligibility, wrong-trade certificates, closed notices, unknown handling, protected-field ranking invariance, non-Rahul real extraction, bilingual interview/evaluation, and one-page bilingual PDF generation.

### Verification recorded before publication

- Snapshot load: 28 opportunities (20 verified, 8 demo) and 14 courses (10 verified, 4 demo).
- `npm test`: 10 tests passed.
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run build`: passed with all new API routes included.
- Local production-browser smoke: guest seeker entry worked; a real typed Sunita introduction produced Sunita rather than Rahul; explicit Rahul demo loaded only when selected; deterministic matches showed an eligible demo role with its source badge; interview showed five bilingual role-specific questions and a dedicated English/हिंदी toggle.
- Final check tightened certificate matching so NCVT Electrician cannot satisfy NCVT Fitter, and closed official notices cannot be marked currently eligible.
- Commit, remote push, and remote-SHA verification are the remaining publication steps for this log entry.
