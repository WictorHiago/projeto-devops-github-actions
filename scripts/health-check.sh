#!/usr/bin/env bash
set -euo pipefail

URL="${1:-http://localhost:8080/api/health}"
MAX_RETRIES="${2:-10}"
SLEEP_SECODS="${3:-5}"

echo "Iniciando health-check em: $URL"

for i in $(seq 1 "$MAX_RETRIES"); do
    STATUS_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "$URL" || echo "000")

    if [ "$STATUS_CODE" -eq 200 ]; then
        echo "Health-check OK (HTTP 200) na tentativa $i/$MAX_RETRIES."
        exit 0
    fi

    echo "Tentativa $i/$MAX_RETRIES falhou (HTTP $STATUS_CODE). Aguardando ${SLEEP_SECODS}s..."
    sleep "$SLEEP_SECODS"
done

echo "ERRO: Aplicação não respondeu HTTP 200 após $MAX_RETRIES tentativas."
exit 1
