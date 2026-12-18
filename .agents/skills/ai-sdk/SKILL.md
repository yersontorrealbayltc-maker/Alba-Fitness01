---
name: "ai-sdk"
description: >
  Server-side AI orchestration guidelines for Alba Intelligence using
  @google/genai: strict server-side key isolation, structured JSON outputs,
  skill-aware system prompting, rate/quota guards, and fail-closed error
  propagation.
scope: "alba-fitness"
version: "1.0.0"
triggers:
  - "ai-sdk"
  - "ia"
  - "gemini"
  - "alba intelligence"
  - "coach ia"
  - "prompt"
  - "streaming"
---

# AI SDK — Alba Intelligence & `@google/genai` Server Architecture

Runtime modules: `server/geminiService.ts`, `server/gemini/*`, and `shared/skills/skillsRegistry.ts` (`buildSkillContextPrompt`, re-exported via `src/skills/index.ts`).

## Non-Negotiable Architecture Rules
1. **Server-Side Only**: All `@google/genai` calls live in `server/` behind authenticated Express `/api/ai/*` endpoints. Never expose `GEMINI_API_KEY` or invoke Gemini directly from browser code.
2. **Approved Current Models Only**: Use `gemini-4-hydrogen` (fast text/JSON), `gemini-4-neon` (complex reasoning/planning), or `gemini-3.5-flash-lite` (lightweight tasks). Never use deprecated `gemini-1.5-*` or `gemini-2.0-*` models.
3. **Skill-Aware Routing**: Route incoming fitness, RP volume, nutrition, assessment, and social queries through `findMatchingSkills()` so system prompts inject precise domain constraints without bloating context.
4. **Structured Output & Validation**: Enforce JSON schemas and runtime normalizers (`validateAndNormalizeGeminiFoodPayload`, `aiProgramProposalValidator`) before persisting or displaying AI plans.
5. **Auth, Quotas & Secret Redaction**: Every `/api/ai/*` endpoint verifies Firebase Auth Bearer tokens, enforces per-user daily/minute quotas, and sanitizes errors via `sanitizeSecretFreeError`.
