#!/usr/bin/env bash
# Publica o site cifraorante.com (Hostinger): página de entrada na raiz + app em /app/.
# 1) monta a branch "hostinger" a partir de entrada/ e app/ do HEAD e envia ao GitHub;
# 2) o servidor baixa essa branch do GitHub por SSH (chave ~/.ssh/cifraorante_hostinger).
# O default.php da Hostinger fica na pasta, mas o index.html tem prioridade. Nada é apagado no servidor.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
export GIT_INDEX_FILE="$(git rev-parse --git-dir)/indice-hostinger"
rm -f "$GIT_INDEX_FILE"
git read-tree HEAD:entrada
git read-tree --prefix=app/ HEAD:app
ARVORE=$(git write-tree)
unset GIT_INDEX_FILE
rm -f "$(git rev-parse --git-dir)/indice-hostinger"
git fetch -q origin hostinger || true
PAI=$(git rev-parse -q --verify refs/remotes/origin/hostinger || true)
C=$(git commit-tree "$ARVORE" ${PAI:+-p "$PAI"} -m "Site da Hostinger: entrada + app ($(git rev-parse --short HEAD))")
git push -q origin "$C:refs/heads/hostinger"
echo "branch hostinger = $C"
ssh -i ~/.ssh/cifraorante_hostinger -p 65002 -o BatchMode=yes u213497660@82.112.247.218 '
  set -e; D=~/domains/cifraorante.com; G=$D/site.git; W=$D/public_html
  git --git-dir="$G" fetch -q --depth 1 origin hostinger
  git --git-dir="$G" --work-tree="$W" checkout -q -f FETCH_HEAD -- .
  git --git-dir="$G" log -1 --format="no ar: %h %s" FETCH_HEAD'
