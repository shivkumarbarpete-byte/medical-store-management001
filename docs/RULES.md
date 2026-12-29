# Working Rules

These rules apply to all phases of the project:

1. **Source of Truth:** `docs/SPEC.md` is the source of truth. `legacy/` holds the old static website — reuse its design, content, and store details only. Never copy its JavaScript (it calls an AI API from the browser and guesses stock availability).
2. **Documentation:** Keep `docs/RULES.md` and `docs/PROGRESS.md` updated. Update `docs/PROGRESS.md` after every step (done, pending, decisions, how to run).
3. **Plan Before Coding:** Before coding any phase, show a clear plan and wait for user approval.
4. **One Step at a Time:** Execute one step at a time, then stop and wait until the user says `"next"`.
5. **Teaching Format:** For each step, explain the concept and *why* in simple Hinglish first, then write complete working files with exact file paths (no snippets).
6. **Terminal Commands:** Give terminal commands one at a time.
7. **No Invented Business Rules:** Never invent business rules. Always ask the user when anything is unclear.
8. **Secrets & Environment:** Keep secrets only in `.env`. Keep `.env.example` updated and never commit `.env`.
9. **Phase Wrap-up:** End every phase with manual test steps, automated tests (Jest + Supertest where applicable), and 5 interview questions.
