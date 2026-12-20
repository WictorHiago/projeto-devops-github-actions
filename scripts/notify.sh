#!/usr/bin/env bash
set -euo pipefail

STATUS="${1:-info}"
MESSAGE="${2:-Notificação do pipeline Mini UptimeRobot}"
WEBHOOK_URL="${DISCORD_WEBHOOK_URL:-}"

if [ -z "$WEBHOOK_URL" ]; then
	echo "Aviso: DISCORD_WEBHOOK_URL não definida. Notificação ignorada."
	exit 0
fi

case "$STATUS" in
	success)
		PREFIX="[SUCESSO]"
		;;
	failure)
		PREFIX="[FALHA]"
		;;
	*)
		PREFIX="[INFO]"
		;;
esac

PAYLOAD=$(cat <<EOF
{
	"content": "${PREFIX} ${MESSAGE}"
}
EOF
)

HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" \
  "$WEBHOOK_URL")

if [ "$HTTP_CODE" -lt 200 ] || [ "$HTTP_CODE" -ge 300 ]; then
  echo "ERRO: Falha ao enviar notificação para o Discord (HTTP $HTTP_CODE)."
  exit 1
fi

echo "Notificação enviada com sucesso (HTTP $HTTP_CODE)."







