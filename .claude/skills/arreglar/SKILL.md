---
name: arreglar
description: Fix what Emilio reports while using Falcore, from his message to the merged PR. Use when he describes an error or asks for a small change ("esto se ve mal", "no anda", "cambiá esto"), with or without a photo, and names no issue. For the cards on the project board use seguir-issues.
---

# Arreglar lo que Emilio reporta

Emilio uses Falcore on his iPhone and sends what he finds, often dictated and from the phone. He does not program. His message, with or without a photo, is all he has to do.

## Steps

1. **Understand the report.** Look at the photo, find the screen and the code behind it, and search the closed issues for a decision about it (`gh issue list --state all --search "..."`). If you cannot tell what is wrong, ask him one short question. Otherwise do not wait for an OK.
2. **Start from fresh main.** Commit or finish earlier work first; never drop it. Then `git fetch origin` and `git switch -c fix-short-slug --no-track origin/main`. Run `npm ci` if `package-lock.json` changed.
3. **Open the issue** with its labels and milestone, add it to the board (`gh project item-add 1 --owner emifalconekk --url URL`) and move it to In Progress with `.claude/skills/seguir-issues/board.sh`. The repo is public: describe the error with invented data, and never upload his photos or his real numbers.
4. **Fix it** with steps 5 to 9 of `.claude/skills/seguir-issues/SKILL.md`. Reproduce an error with a failing test first. He is in this chat, so ask him here, not on the issue. Show him the mock here too when a screen needs a new design.
5. **Merge when CI is green:** `gh pr checks N --watch`, then `gh pr merge N --squash`, delete the remote branch and move the card to Done. If CI is red, fix it on the branch.
6. **Wait for the deploy** of that commit (`gh run list --workflow deploy`). If it fails, tell him the fix is not live yet.
7. **Tell him** in Spanish, in two or three lines: what was wrong, what changed, and what to look at after closing and opening Falcore.

Several reports in one message: one issue and one PR each, in order, unless they share the same cause. A report that arrives while you work waits its turn, unless it corrects the current one.
