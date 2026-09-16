# BhashaHire judge flow

1. Open `/` and continue as a guest job seeker; Google OAuth is not required.
2. Choose **Speak now** or type a real introduction. Ordinary input always creates a fresh profile—Rahul appears only when his demo card is explicitly selected.
3. Review evidence, answer the adaptive question, and edit anything uncertain.
4. Open matches. Green means every hard rule is met; yellow means confirmation is required; red means a confirmed hard requirement is missing. Relevance percentage is separate.
5. Open a source badge to inspect its official URL or explicit demo provenance.
6. Download the bilingual one-page PDF.
7. Open interview prep, use the **English / हिंदी** toggle, answer a generated question by voice or text, and select **Evaluate answer**. Feedback evaluates content only.

## Credential-free fallback

- Profile extraction, matching, interview questions, evaluation, and PDF generation work deterministically without API keys.
- With `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL`, supported AI steps use Claude and show `claude` as the provider.
- Browser speech recognition is attempted first. Server transcription requires `OPENAI_API_KEY` and `OPENAI_TRANSCRIPTION_MODEL`; otherwise the transcript stays editable by typing.

## Honest data boundary

This repository ships a dated, bounded snapshot—not a live vacancy portal. Verified rows cite official DRDO/NCVT sources. Hackathon-only opportunity/course rows are marked `DEMO` in data and UI. BhashaHire never submits an application or promises employment.
