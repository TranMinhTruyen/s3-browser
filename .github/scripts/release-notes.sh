#!/usr/bin/env bash
# In nội dung GitHub Release của một version: mục "## [version]" trong CHANGELOG.md.
# Dùng: release-notes.sh <version>. Thiếu mục (hoặc mục rỗng) thì lỗi để không ra bản với ghi chú chung chung.
set -euo pipefail

notes=$(awk -v head="## [$1]" 'index($0, head) == 1 { found = 1; next } /^## / { found = 0 } found' CHANGELOG.md)
if [ -z "${notes//[[:space:]]/}" ]; then
  echo "::error::CHANGELOG.md chưa có nội dung ở mục ## [$1]" >&2
  exit 1
fi
printf '%s\n\n**Full changelog**: https://github.com/%s/blob/v%s/CHANGELOG.md\n' "$notes" "$GITHUB_REPOSITORY" "$1"
