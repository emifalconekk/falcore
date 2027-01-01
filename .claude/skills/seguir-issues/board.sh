#!/usr/bin/env bash
# Helpers for the Falcore project board, used by the seguir-issues skill.
#   board.sh sweep          move Ready / In Progress cards whose issue is closed to Done
#   board.sh next           print the next issue to work on (Todo, lowest Orden, nothing open blocking it, not waiting for Emilio)
#   board.sh move N STATUS  move issue N to Todo | "In Progress" | Ready | Done
set -euo pipefail

OWNER=emifalconekk
REPO=emifalconekk/falcore
PROJECT_NUMBER=1
PROJECT_ID=PVT_kwHODKP5bs4Bv9pj
STATUS_FIELD=PVTSSF_lAHODKP5bs4Bv9pjzht71Ms

option_id() {
  case "$1" in
    Todo) echo c568d536 ;;
    "In Progress") echo 30941d79 ;;
    Ready) echo e5aef6c8 ;;
    Done) echo baf456b6 ;;
    *) echo "unknown status: $1" >&2; exit 1 ;;
  esac
}

# One line per issue card: item_id number status orden
cards() {
  gh project item-list "$PROJECT_NUMBER" --owner "$OWNER" --limit 200 --format json \
    --jq '.items[] | select(.content.type == "Issue") | "\(.id) \(.content.number) \(.status // "none" | gsub(" "; "_")) \(.orden // "none")"'
}

issue_state() { gh issue view "$1" --repo "$REPO" --json state --jq .state; }

waits_for_emilio() {
  gh issue view "$1" --repo "$REPO" --json labels --jq 'any(.labels[]; .name == "needs: emilio")'
}

open_blockers() {
  gh api "repos/$REPO/issues/$1/dependencies/blocked_by" --jq '[.[] | select(.state == "open") | .number] | join(" ")'
}

move() {
  local item
  item=$(cards | awk -v n="$1" '$2 == n { print $1 }')
  [ -n "$item" ] || { echo "issue #$1 is not on the board" >&2; exit 1; }
  gh project item-edit --project-id "$PROJECT_ID" --id "$item" --field-id "$STATUS_FIELD" \
    --single-select-option-id "$(option_id "$2")" > /dev/null
  echo "#$1 -> $2"
}

sweep() {
  cards | while read -r _ number status _; do
    case "$status" in
      Ready|In_Progress) [ "$(issue_state "$number")" = CLOSED ] && move "$number" Done ;;
    esac
  done
  return 0
}

next() {
  cards | awk '$3 == "Todo" && $4 != "none"' | sort -k4,4n | while read -r _ number _ _; do
    [ "$(issue_state "$number")" = OPEN ] || continue
    [ "$(waits_for_emilio "$number")" = false ] || continue
    if [ -z "$(open_blockers "$number")" ]; then echo "$number"; return 0; fi
  done
}

case "${1:-}" in
  sweep) sweep ;;
  next) next ;;
  move) move "$2" "$3" ;;
  *) echo "usage: board.sh sweep | next | move N STATUS" >&2; exit 1 ;;
esac
