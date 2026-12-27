#!/usr/bin/env bash
# Publica o Cifra Orante nos DOIS endereços, sempre juntos e na mesma versão:
#   1) https://cifraorante.com            (Hostinger): página de entrada na raiz + app em /app/
#   2) https://amx11.github.io/cifras-liturgicas  (GitHub Pages, branch gh-pages): o app
# A versão do site fica amarrada ao git:
#   - só vai ao ar o que está no commit atual da master (nada sem commit) e a master é enviada ao GitHub antes;
#   - se o app mudou desde a última publicação, a VERSAO de app/sw.js tem que ter subido;
#   - cada versão publicada ganha uma tag no git com o mesmo nome (cl-vNNN → commit);
#   - no fim, os dois endereços são conferidos: os dois têm que responder com a mesma VERSAO.
# Uso: bash tools/publicar.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
SITE=https://cifraorante.com/app
PAGES=https://amx11.github.io/cifras-liturgicas
erro() { echo "NÃO PUBLICADO: $*" >&2; exit 1; }
versao_de() { sed -n "s/^const VERSAO = '\([^']*\)';.*/\1/p" | head -1; }

# ---------- travas: o que vai ao ar é exatamente um commit ----------
[ "$(git rev-parse --abbrev-ref HEAD)" = master ] || erro "troque para a branch master."
[ -z "$(git status --porcelain -- app)" ] || erro "há arquivo em app/ alterado ou novo sem commit. Faça o commit (ou desfaça) e publique de novo."
# sugestões da Arquidiocese: não publica com elas velhas
node tools/testes/repertorios-em-dia.mjs || erro "as sugestões de repertório estão velhas."
# lista do acervo offline (hash de cada arquivo do app): tem que estar em dia com o commit
node tools/gerar-acervo.mjs > /dev/null
if node -e "
  const { execSync } = require('child_process'), fs = require('fs');
  const novo = JSON.parse(fs.readFileSync('app/data/acervo.json', 'utf8')).arquivos;
  const doCommit = JSON.parse(execSync('git show HEAD:app/data/acervo.json', { maxBuffer: 1 << 28 })).arquivos;
  process.exit(JSON.stringify(novo) === JSON.stringify(doCommit) ? 0 : 1);"; then
  git checkout -q -- app/data/acervo.json            # igual (só a data de geração mudou): volta ao do commit
else
  erro "a lista do acervo offline (app/data/acervo.json) estava desatualizada e foi gerada de novo. Faça o commit dela e publique de novo."
fi
VERSAO=$(versao_de < app/sw.js)
[ -n "$VERSAO" ] || erro "não achei a VERSAO em app/sw.js."
git fetch -q origin master hostinger gh-pages
git merge-base --is-ancestor origin/master HEAD || erro "o GitHub tem commits que este computador não tem. Rode git pull e publique de novo."
NO_AR=$(git show origin/hostinger:app/sw.js | versao_de)
if [ "$(git rev-parse HEAD:app)" != "$(git rev-parse origin/hostinger:app)" ] && [ "$VERSAO" = "$NO_AR" ]; then
  erro "o app mudou desde a última publicação, mas a VERSAO continua $VERSAO. Suba a VERSAO em app/sw.js, faça o commit e publique de novo."
fi
if git rev-parse -q --verify "refs/tags/$VERSAO" > /dev/null && ! git diff --quiet "$VERSAO" HEAD -- app ':(exclude)app/data/repertorios.json' ':(exclude)app/data/acervo.json'; then
  erro "a tag $VERSAO já existe no git com outro conteúdo do app. Suba a VERSAO em app/sw.js."
fi
PAGINAS=$(git subtree split --prefix app 2> /dev/null)
git merge-base --is-ancestor origin/gh-pages "$PAGINAS" || erro "a branch gh-pages do GitHub não é continuação do histórico do app (alguém publicou por fora?). Não forcei nada."
echo "Publicando $VERSAO (commit $(git rev-parse --short HEAD)) nos dois endereços..."

# ---------- git: master e tag da versão ----------
git push -q origin HEAD:refs/heads/master
if ! git rev-parse -q --verify "refs/tags/$VERSAO" > /dev/null; then git tag -a "$VERSAO" -m "Versão $VERSAO publicada" HEAD; fi
git push -q origin "refs/tags/$VERSAO"

# ---------- 1) cifraorante.com: branch "hostinger" = entrada/ na raiz + app/ ; o servidor baixa por SSH ----------
# (chave ~/.ssh/cifraorante_hostinger; o default.php da Hostinger fica na pasta, mas o index.html tem prioridade;
#  nada é apagado no servidor)
export GIT_INDEX_FILE="$(git rev-parse --git-dir)/indice-hostinger"
rm -f "$GIT_INDEX_FILE"
git read-tree HEAD:entrada
git read-tree --prefix=app/ HEAD:app
ARVORE=$(git write-tree)
rm -f "$GIT_INDEX_FILE"
unset GIT_INDEX_FILE
if [ "$ARVORE" != "$(git rev-parse 'origin/hostinger^{tree}')" ]; then
  C=$(git commit-tree "$ARVORE" -p "$(git rev-parse origin/hostinger)" -m "Site da Hostinger: entrada + app ($(git rev-parse --short HEAD), $VERSAO)")
  git push -q origin "$C:refs/heads/hostinger"
fi
ssh -i ~/.ssh/cifraorante_hostinger -p 65002 -o BatchMode=yes u213497660@82.112.247.218 '
  set -e; D=~/domains/cifraorante.com; G=$D/site.git; W=$D/public_html
  git --git-dir="$G" fetch -q --depth 1 origin hostinger
  git --git-dir="$G" --work-tree="$W" checkout -q -f FETCH_HEAD -- .
  git --git-dir="$G" log -1 --format="cifraorante.com: %h %s" FETCH_HEAD'

# ---------- 2) GitHub Pages: branch gh-pages = histórico só da pasta app/ (avanço simples, sem forçar) ----------
if [ "$PAGINAS" != "$(git rev-parse origin/gh-pages)" ]; then git push -q origin "$PAGINAS:refs/heads/gh-pages"; fi
echo "GitHub Pages: $(git rev-parse --short "$PAGINAS") enviado"

# ---------- conferência: os dois endereços têm que responder com a mesma versão ----------
no_ar() { curl -fsS -m 20 "$1/sw.js?c=$(date +%s)" 2> /dev/null | versao_de || true; }
A=""; B=""
for _ in $(seq 1 36); do                               # o GitHub Pages leva 1 a 3 minutos para trocar
  A=$(no_ar "$SITE"); B=$(no_ar "$PAGES")
  [ "$A" = "$VERSAO" ] && [ "$B" = "$VERSAO" ] && break
  sleep 10
done
echo "  git (tag $VERSAO)        : $(git rev-parse --short "$VERSAO^{commit}")"
echo "  cifraorante.com          : ${A:-sem resposta}"
echo "  amx11.github.io          : ${B:-sem resposta}"
if [ "$A" = "$VERSAO" ] && [ "$B" = "$VERSAO" ]; then echo "No ar: $VERSAO nos dois endereços."; else
  echo "ATENÇÃO: os endereços ainda não respondem todos com $VERSAO. Rode de novo para conferir." >&2; exit 2; fi
