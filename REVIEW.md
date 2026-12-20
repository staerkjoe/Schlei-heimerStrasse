# Review Guidelines (REVIEW.md)

This file defines the project review policies and instructions for the agentic code review pipeline.

## 🎯 Review Focus & Non-Goals

### What to Flag (Priority):
1. **Critical & High Logic Bugs:** Broken assumptions, state mutations, unhandled promise rejections, race conditions, off-by-one errors.
2. **Security & Secrets:** Hardcoded credentials or API keys, bypass of `onepassword-proxy` or Disruptive Stack secrets policy, command/SQL/SSRF/path traversal injections.
3. **Broken Callers & Regressions:** Changed function signatures, interfaces, or return types where call sites or imports in the codebase were not updated.
4. **Contract & Doc Inconsistencies:** New behaviors violating rules in `AGENTS.md` or making project documentation outdated.

### What NOT to Flag (Non-Goals):
1. **Formatting & Style Nits:** Spacing, indentation, semicolons, import sorting (covered by automated linters).
2. **Pedantic Refactorings:** "Could be written in one line" or cosmetic variable renames unless they directly resolve a defect.
3. **Test Code Style:** Test files may contain repetitive setup or mocks; do not flag unless mocks are fundamentally broken.
4. **Knowledge Cutoff & Modern Identifiers:** Do not flag model identifiers (such as `gemini-3.8-flash`, `gemini-3.7-flash`), modern library versions, or current dates/years (e.g., 2026) as non-existent or hallucinated due to training data cutoff.

---

## 🚦 Risk Tiers

- **HIGH RISK (Mandatory Human Sign-off):**
  - Changes to `.github/workflows/` (CI/CD security boundaries).
  - Changes to authentication, session management, or credential handling.
- **MEDIUM RISK:**
  - Core business logic changes, script orchestration, API contract modifications.
- **LOW RISK:**
  - Documentation, markdown files, test additions, comments.

---

## 🔎 Evidence Requirement

- Every flagged issue MUST include the exact relative file path and line number where the issue occurs.
- Provide a concrete, actionable explanation or code snippet illustrating why the line fails and how to fix it.
- Tag findings accurately:
  - `Important`: Newly introduced bugs or vulnerabilities in this PR.
  - `Nit`: Non-blocking minor suggestion.
  - `Pre-existing`: Latent issue in adjacent code that was touched or discovered, but not caused by this PR.
