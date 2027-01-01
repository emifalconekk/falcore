---
name: seguir-issues
description: Take the next issue from the Falcore project board, solve it end to end and leave its PR ready for Emilio. Use when Emilio says "seguí con las issues", "seguir con las issues", "la próxima issue" or similar.
---

# Seguir con las issues

Emilio works one issue per chat. This skill picks the next card on the [Falcore board](https://github.com/users/emifalconekk/projects/1), solves it and leaves the PR for him to review and merge. The board's README explains the phases and the cross-cutting decisions: read it once with `gh project view 1 --owner emifalconekk`.

Board columns: **Todo** → **In Progress** (a chat is on it) → **Ready** (PR open, waiting for Emilio) → **Done** (PR merged, issue closed).

`board.sh` (next to this file) does the board work. Run it with bash from the repo root: `bash .claude/skills/seguir-issues/board.sh <command>`.

## Steps

1. **Tidy the board:** `board.sh sweep` moves to Done every Ready or In Progress card whose issue is already closed. Then look at the open issues labeled `needs: emilio`: if he already answered in the comments, remove the label so `next` offers the issue again.
2. **Pick the issue:** `board.sh next` prints the open Todo issue with the lowest Orden that nothing open blocks and that does not wait for Emilio (`needs: emilio`). If it prints nothing, tell Emilio there is no issue ready to start (say which ones are blocked and by what, and which wait for his answer) and stop. If Emilio named an issue, use that one instead, but check its blockers first.
3. **Claim it:** `board.sh move N "In Progress"`, so a parallel chat skips it.
4. **Start from fresh main:** `git fetch origin`, then a new branch from `origin/main` named `issue-N-short-slug`. Use a worktree if the main checkout has someone else's work in progress.
5. **Read before writing:** the issue, every issue it links, and its mock if it has one (the claude.ai artifact links open with the claude-artifacts `read_artifact` tool). Read the code it touches. Only if a technical question is still open after reading, ask the `investigador` subagent.
6. **The issue is the approved plan.** Do not wait for an OK. Stop and ask Emilio only when the issue contradicts the code, `AGENTS.md` or another issue, or needs a decision only he can make. In that case add the `needs: emilio` label, comment the question on the issue, move the card back to Todo and stop. If the issue changes a screen and has no approved design, ask the `disenador` subagent for a mock and get Emilio's OK before coding, the same way as any decision only he can make. Put the mock in the issue comment, never loose in the worktree; his OK there makes it the approved design.
7. **Do the work** following `AGENTS.md`: TDD, small commits in English, `npm run check` green. The main session writes the code. Use the `programador` subagent only for independent parts: no shared files, and neither needs the other's result. The main session checks and commits its work.
8. **Check it on the phone size** when the issue changes a screen: run the web locally and look at it at 390×844 (`npx playwright test -c web` covers the screen tests).
9. **Review, then open the PR:** always run the `revisor` subagent on the diff against `origin/main`. Fix what it confirms, run `npm run check` again and review again if it said "Necesita cambios", two rounds at most. Write in the PR any finding you left out and why. Then push the branch, `gh pr create` with `Closes #N`, a short description for a person, the `npm run check` output, and a screenshot for screen changes. Labels and milestone as the issue.
10. **Hand it over:** `board.sh move N Ready`. Tell Emilio in Spanish, in two or three lines: what changed, the PR link, and anything he should look at on his iPhone.

One issue per chat. Do not start the next one; Emilio opens a new chat for it.

## When Emilio merges
The issue closes through `Closes #N`. If the board's "Item closed" workflow is on, the card moves to Done by itself; if not, the next run's `sweep` moves it.

## Auto mode
When Emilio asks to do all the issues ("haceme todas las issues", "hacelo automático"), loop instead of stopping after one:
- After step 9, wait for CI (`gh pr checks N --watch`). Green: mark the PR ready, `gh pr merge N --squash --delete-branch`, `board.sh move N Done`, and take the next issue from fresh `main`. Red: fix it on the branch and wait again.
- An issue that needs a decision only Emilio can make: label `needs: emilio`, comment the question, card back to Todo, and go on with the next one. Same for issues that need his hands (an Apple account, a device, a paid service).
- An existing test the issue makes obsolete (it pins the old behavior the issue replaces): update it in its own commit and say so in the PR.
- At the end, one summary for Emilio: what merged, what is waiting on him and why.
