#!/bin/bash
# Abre um Chrome separado que só sai pela Alemanha, para entrar na live como
# espectador (ver e jogar) pelo mesmo servidor da Hetzner do LIVE Studio.
#
# 1. Lê o proxy.env do servidor da Hetzner (o mesmo do abrir-alemanha.sh), sem
#    executá-lo.
# 2. Abre um túnel "ssh -D" próprio (SOCKS5 em 127.0.0.1:1083), separado do túnel
#    do LIVE Studio (1082): fechar um não derruba o outro. Refaz-se se cair.
# 3. Confere que a saída é DE. Se não for, para sem abrir o Chrome.
# 4. Abre o Chrome com um perfil só dele (~/Chrome-Alemanha: login e cookies
#    ficam guardados de uma vez para outra), proxy obrigatório, DNS só pelo
#    proxy, WebRTC sem vazar o IP do Brasil, alemão e fuso de Berlim.
#    Ao fechar o Chrome (⌘Q), fecha o túnel.
#
# Uso:
#   bash scripts/abrir-chrome-alemanha.sh                  # abre de verdade
#   bash scripts/abrir-chrome-alemanha.sh --dry-run        # só mostra o que faria
#   opções: --env CAMINHO/proxy.env  --porta 1083  --perfil PASTA
#           --url https://www.tiktok.com/@conta/live
set -u

CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
ENV_ARQ="${LSL_PROXY_ENV:-/Users/sergiohlb/dev/baile-das-baratinhas/vm/proxy/proxy.env}"
PORTA=1083
PERFIL="$HOME/Chrome-Alemanha"
URL="https://www.tiktok.com/live"
DRY=0
TOTAL=4
INICIO=$(date +%s)

erro() {
  echo "ERRO: $*" >&2
  # Aberto pelo Dock não há terminal para ler o erro: mostra numa janela.
  if [ ! -t 2 ] && [ "$DRY" = 0 ] && command -v osascript >/dev/null; then
    osascript -e "display alert \"Chrome (Alemanha)\" message \"$(printf '%s' "$*" | tr '"' "'")\"" >/dev/null 2>&1
  fi
  exit 1
}

etapa() {  # etapa N "texto"
  echo "[$1/$TOTAL] $(( $1 * 100 / TOTAL ))% · $2 · $(( $(date +%s) - INICIO ))s"
}

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --env) ENV_ARQ="${2:-}"; shift ;;
    --porta) PORTA="${2:-}"; shift ;;
    --perfil) PERFIL="${2:-}"; shift ;;
    --url) URL="${2:-}"; shift ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) erro "opção desconhecida: $1" ;;
  esac
  shift
done

case "$PORTA" in
  ''|*[!0-9]*) erro "porta inválida: '$PORTA' (use um número, ex.: --porta 1083)" ;;
esac
[ "$PORTA" -ge 1024 ] && [ "$PORTA" -le 65535 ] || erro "porta fora do intervalo 1024–65535: $PORTA"
case "$URL" in
  http://*|https://*) ;;
  *) erro "url inválida: '$URL' (use um endereço http:// ou https://)" ;;
esac
[ -n "$PERFIL" ] || erro "--perfil vazio"

# ---- 1. proxy.env ------------------------------------------------------------
etapa 1 "lendo $ENV_ARQ"
[ -f "$ENV_ARQ" ] || erro "não achei o proxy.env em $ENV_ARQ (gere com vm/proxy/hetzner.py criar, ou passe --env)"
HOST="" USUARIO="" CHAVE="$HOME/.ssh/proxy_de" PORTA_SSH=22
while IFS= read -r linha || [ -n "$linha" ]; do
  case "$linha" in ''|\#*) continue ;; esac
  chave_env="${linha%%=*}"
  valor="${linha#*=}"
  [ "$chave_env" = "$linha" ] && continue
  valor="${valor%\"}"; valor="${valor#\"}"; valor="${valor%\'}"; valor="${valor#\'}"
  case "$chave_env" in
    PROXY_SSH_HOST) HOST="$valor" ;;
    PROXY_SSH_USER) USUARIO="$valor" ;;
    PROXY_SSH_CHAVE) CHAVE="${valor/#\~/$HOME}" ;;
    PROXY_SSH_PORTA) PORTA_SSH="$valor" ;;
  esac
done < "$ENV_ARQ"
[ -n "$HOST" ] && [ -n "$USUARIO" ] || erro "$ENV_ARQ sem PROXY_SSH_HOST ou PROXY_SSH_USER"

SSH_CMD=(ssh -N -o BatchMode=yes -o ExitOnForwardFailure=yes -o ServerAliveInterval=15 -o ServerAliveCountMax=3
  -o StrictHostKeyChecking=accept-new -p "$PORTA_SSH" -i "$CHAVE" -D "127.0.0.1:$PORTA" "$USUARIO@$HOST")
CHROME_ARGS=(
  "--user-data-dir=$PERFIL"
  "--proxy-server=socks5://127.0.0.1:$PORTA"
  # Nenhum nome é resolvido no Mac (o DNS vai pelo proxy); o localhost continua local.
  "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1"
  "--webrtc-ip-handling-policy=disable_non_proxied_udp"
  "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"
  "--lang=de-DE" "--accept-lang=de-DE,de"
  "--no-first-run" "--no-default-browser-check"
  "$URL"
)

if [ "$DRY" = 1 ]; then
  etapa 2 "túnel (ensaio): ${SSH_CMD[*]}"
  etapa 3 "conferir saída DE (ensaio): curl --socks5-hostname 127.0.0.1:$PORTA https://ipinfo.io/country"
  etapa 4 "Chrome (ensaio): TZ=Europe/Berlin $CHROME ${CHROME_ARGS[*]}"
  exit 0
fi

[ -x "$CHROME" ] || erro "Google Chrome não encontrado em $CHROME"
[ -f "$CHAVE" ] || erro "chave SSH não encontrada: $CHAVE"
# Com o perfil já aberto, o Chrome só passaria o endereço para a janela que existe.
if pgrep -f -- "--user-data-dir=$PERFIL" >/dev/null; then
  erro "o Chrome da Alemanha já está aberto (perfil $PERFIL). Use a janela dele ou feche-o (⌘Q) e abra de novo."
fi

# ---- 2. túnel ----------------------------------------------------------------
etapa 2 "abrindo o túnel até $HOST (SOCKS5 em 127.0.0.1:$PORTA)"
if nc -z 127.0.0.1 "$PORTA" 2>/dev/null; then
  erro "a porta $PORTA já está em uso. Feche o que a usa ou escolha outra com --porta."
fi
(
  trap 'kill $filho 2>/dev/null; exit 0' TERM INT
  while :; do
    "${SSH_CMD[@]}" 2>/dev/null &
    filho=$!
    wait $filho
    sleep 3
  done
) &
LACO=$!
fechar() {
  kill "$LACO" 2>/dev/null
  wait "$LACO" 2>/dev/null
  echo "túnel fechado · $(( $(date +%s) - INICIO ))s"
}
trap fechar EXIT
trap 'exit 130' INT TERM

# ---- 3. saída DE -------------------------------------------------------------
etapa 3 "conferindo se a saída é pela Alemanha"
PAIS=""
for i in 1 2 3 4 5 6 7 8 9 10; do
  if nc -z 127.0.0.1 "$PORTA" 2>/dev/null; then
    PAIS=$(curl -s --max-time 10 --socks5-hostname "127.0.0.1:$PORTA" https://ipinfo.io/country | tr -d '[:space:]')
    [ -n "$PAIS" ] && break
  fi
  echo "      esperando o túnel… tentativa $i/10 · $(( $(date +%s) - INICIO ))s"
  sleep 2
done
[ -n "$PAIS" ] || erro "o túnel não respondeu em ~40 s. O servidor da Hetzner está ligado? (hetzner.py status)"
[ "$PAIS" = "DE" ] || erro "a saída deu '$PAIS', não DE. Não abri o Chrome."
echo "      saída: DE"

# ---- 4. Chrome ---------------------------------------------------------------
etapa 4 "abrindo o Chrome pela Alemanha em $URL (feche o Chrome com ⌘Q para fechar o túnel)"
mkdir -p "$PERFIL"
# Em Apple Silicon, nativo (aberto a partir de um processo Intel, o Chrome iria pelo Rosetta e travaria).
NATIVO=()
[ "$(/usr/sbin/sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] && NATIVO=(/usr/bin/arch -arm64)
TZ=Europe/Berlin ${NATIVO[@]+"${NATIVO[@]}"} "$CHROME" "${CHROME_ARGS[@]}" >/dev/null 2>&1
echo "Chrome fechado · $(( $(date +%s) - INICIO ))s"
