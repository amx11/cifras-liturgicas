#!/usr/bin/env bash
# Robô das sugestões de repertório (roda no GitHub, ver .github/workflows/repertorios.yml):
#   busca na Arquidiocese → commit na master → GitHub Pages (gh-pages) e branch "hostinger".
# Só leva DADOS ao ar: se a master tiver mudança do app ainda não publicada, fica só o commit na master
# (o app publicado lê a lista nova direto da master).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
DADOS=(app/data/repertorios.json app/data/acervo.json)

node tools/importar-repertorios.mjs
node tools/testes/repertorios-em-dia.mjs || echo "::warning::a Arquidiocese publicou menos de 3 semanas à frente"
git fetch -q origin master hostinger gh-pages

if ! git diff --quiet -- app/data/repertorios.json; then
  node tools/gerar-acervo.mjs
  git add -- "${DADOS[@]}"
  git commit -qm "Sugestões de repertório da Arquidiocese atualizadas (robô)"
  git push -q origin HEAD:refs/heads/master
fi

if ! git diff --quiet origin/hostinger:app HEAD:app -- . ':(exclude)data/repertorios.json' ':(exclude)data/acervo.json'; then
  echo "Há mudança do app sem publicar: site e Pages ficam para o tools/publicar.sh."
  exit 0
fi

if [ "$(git rev-parse HEAD:app)" != "$(git rev-parse origin/hostinger:app)" ]; then
  PAGINAS=$(git subtree split --prefix app 2> /dev/null)
  git push -q origin "$PAGINAS:refs/heads/gh-pages"
  # branch hostinger: a página de entrada continua a publicada; só a pasta app/ é trocada
  export GIT_INDEX_FILE="$(git rev-parse --git-dir)/indice-robo"
  rm -f "$GIT_INDEX_FILE"
  git read-tree origin/hostinger
  git rm -rq --cached app
  git read-tree --prefix=app/ HEAD:app
  C=$(git commit-tree "$(git write-tree)" -p "$(git rev-parse origin/hostinger)" -m "Site da Hostinger: sugestões de repertório (robô)")
  git push -q origin "$C:refs/heads/hostinger"
  echo "gh-pages e hostinger atualizados."
else
  echo "Nada novo."
fi
