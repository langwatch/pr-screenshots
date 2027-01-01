#!/bin/bash
# Uploads screenshots to this public repository, after checking where they were taken and with which account.
#   ./upload.sh --page <address of the page shown> --account <email signed in, or none> --to pr-123/section file.png ...
# Prints the markdown for the pull request. --check stops before uploading.
set -euo pipefail
REPO=langwatch/pr-screenshots
page= account= to= check=; files=()
refuse() { echo "Refused: $1" >&2; exit 1; }
need() { [ "$2" -ge 2 ] || refuse "$1 needs a value."; }
while [ $# -gt 0 ]; do
  case "$1" in
    --page) need "$1" $#; page=$2; shift 2 ;;
    --account) need "$1" $#; account=$(printf %s "$2" | tr '[:upper:]' '[:lower:]'); shift 2 ;;
    --to) need "$1" $#; to=${2%/}; shift 2 ;;
    --check) check=1; shift ;;
    -*) refuse "unknown option $1." ;;
    *) files+=("$1"); shift ;;
  esac
done
[ -n "$page" ] && [ -n "$account" ] && [ -n "$to" ] && [ ${#files[@]} -gt 0 ] ||
  refuse "give --page, --account (or none), --to and at least one file."

[[ "$page" =~ ^https?://([^/?#@:]+)(:[0-9]+)?([/?#].*)?$ ]] || refuse "--page must be a web address without a login in it."
host=$(printf %s "${BASH_REMATCH[1]}" | tr '[:upper:]' '[:lower:]'); path=${BASH_REMATCH[3]:-/}
[[ "$to" =~ ^[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$ && "/$to/" != *"/../"* && "/$to/" != *"/./"* ]] ||
  refuse "--to must be a folder such as pr-123/settings."

local_page=; [[ "$host" =~ ^(localhost|127\.0\.0\.1|.+\.localhost)$ ]] && local_page=1
test_account=; [[ "$account" =~ ^[^@[:space:]]+@([a-z0-9-]+\.)*(example\.(com|org|net|dev)|test|localhost)$ ]] && test_account=1
if [ "$account" = none ]; then
  # signed out: a local page, or a page of our public sites
  if [ -z "$local_page" ]; then
    case "$host" in
      langwatch.ai|www.langwatch.ai|docs.langwatch.ai) ;;
      laze.so|www.laze.so) [[ "$path" != /workspaces* ]] || refuse "a workspace page is never signed out, give the account." ;;
      *) refuse "$host is not a local address or one of our public sites." ;;
    esac
  fi
else
  [ -n "$test_account" ] || refuse "only test accounts (@example.com, @something.test, @something.localhost). Take the picture again with one."
  if [ -z "$local_page" ]; then
    case "$host" in
      app.langwatch.ai|laze.so|www.laze.so) ;;
      *) refuse "$host is not a local address or one of our apps." ;;
    esac
  fi
fi

for f in "${files[@]}"; do
  [ -f "$f" ] || refuse "$f is not a file."
  name=$(basename "$f"); [[ "$name" =~ ^[A-Za-z0-9._-]+\.(png|jpg|jpeg|gif|webp|mp4)$ ]] || refuse "$name must be a picture or mp4 with a plain name."
  [ "$(wc -c < "$f")" -le 20000000 ] || refuse "$name is over 20 MB."
done
echo "Checked: $host, $([ "$account" = none ] && echo signed out || echo test account), ${#files[@]} file(s)."
[ -z "$check" ] || exit 0

body=$(mktemp); trap 'rm -f "$body"' EXIT
for f in "${files[@]}"; do
  dest="$to/$(basename "$f")"
  sha=$(gh api "repos/$REPO/contents/$dest" --jq .sha 2>/dev/null) || sha=
  base64 < "$f" | tr -d '\n' | jq -Rs --arg m "$dest

Shot-from: $host
Shot-account: $([ "$account" = none ] && echo none || echo test)" --arg s "$sha" \
    '{message:$m, content:., branch:"main"} + (if $s == "" then {} else {sha:$s} end)' > "$body"
  gh api -X PUT "repos/$REPO/contents/$dest" --input "$body" --silent
  echo "![$(basename "${f%.*}")](https://raw.githubusercontent.com/$REPO/main/$dest)"
done
