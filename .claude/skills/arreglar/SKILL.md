---
name: arreglar
description: Fix what Emilio reports while using Falcore, from his message to the merged PRs. Use when he sends an error, a small change or a whole list of them ("esto se ve mal", "no anda", "cambiá esto", "me di cuenta de estas cosas"), with or without photos, and names no issue. Also to go on with an unfinished list. For the cards on the project board use seguir-issues.
---

# Arreglar lo que Emilio reporta

Emilio uses Falcore on his iPhone and sends what he finds, often a long list in one message, dictated and from the phone. He does not program. That message, with or without photos, is all he has to do: split it, open the issues and finish them all.

## Once per message

1. **Understand all of it.** Look at every photo, find each screen and the code behind it, and search the closed issues for a decision about it (`gh issue list --state all --search "..."`).
2. **Split it into issues,** one per cause: two symptoms of the same error are one issue. Open them all before fixing anything, so none gets lost. Give each its labels and milestone, end its body with "Reported while using the app.", and add it to the board in Todo (`gh project item-add 1 --owner emifalconekk --url URL`, then `.claude/skills/seguir-issues/board.sh move N Todo`).
   The repo is public: describe the errors with invented data, and never upload his photos or his real numbers.
3. **Send him the list** in one short message, with the order you will follow: errors first, then changes. Put there every question you have, all together. Do not wait for an OK: start with the issues that are clear.

## For each issue, one at a time

1. **Start from fresh main.** Never drop uncommitted work. `git fetch origin`, then `git switch -c issue-N-short-slug --no-track origin/main`. Run `npm ci` if `package-lock.json` changed. Move the card to In Progress.
2. **Fix it** with steps 5 to 9 of `.claude/skills/seguir-issues/SKILL.md`. Reproduce an error with a failing test first. Ask him in this chat, not on the issue. When a screen needs a new design, show him the mock here and go on with the next issue until he answers.
3. **Merge when CI is green:** `gh pr checks N --watch`, then `gh pr merge N --squash`, `git push origin --delete BRANCH` and move the card to Done. If CI is red, fix it on the branch.

Then take the next one. Stop only when all are merged or wait for his answer.

## At the end

Wait for the last deploy (`gh run list --workflow deploy`); if it fails, tell him the fixes are not live yet. Send one summary in Spanish: what is fixed, one line each, what waits for him and why, and what to look at after closing and opening Falcore.

- **New reports while you work:** add them to the list and keep going, unless they correct the current one.
- **An unfinished list in a new chat:** go on with the open issues that say "Reported while using the app."
