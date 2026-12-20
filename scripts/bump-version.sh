#!/usr/bin/env bash
set -euo pipefail

BUMP_TYPE="${1:-patch}"

case "$BUMP_TYPE" in
  patch|minor|major)
    ;;
  *)
    echo "Uso: $0 [patch|minor|major]"
    exit 1
    ;;
esac

NEW_VERSION=$(npm --prefix backend version "$BUMP_TYPE" --no-git-tag-version | tr -d 'v')

npm --prefix frontend version "$NEW_VERSION" --no-git-tag-version --allow-same-version > /dev/null

git add backend/package.json frontend/package.json
git add -f backend/package-lock.json frontend/package-lock.json 2>/dev/null || true

git commit -m "chore(release): v${NEW_VERSION}"
git tag -a "v${NEW_VERSION}" -m "Release v${NEW_VERSION}"

echo "Versão atualizada para v${NEW_VERSION} e tag criada!"
echo "Para enviar ao GitHub, rode: git push origin main --follow-tags"
