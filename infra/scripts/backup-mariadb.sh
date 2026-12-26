#!/usr/bin/env bash
set -Eeuo pipefail

BACKUP_DIR="${BACKUP_DIR:-/opt/backups/trivial}"
COMPOSE_FILE="${COMPOSE_FILE:-compose.vps.yaml}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUTPUT="${BACKUP_DIR}/trivial-${STAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
docker compose -f "${COMPOSE_FILE}" exec -T database \
  mariadb-dump --single-transaction --quick --routines --events \
  -uroot -p"${DB_ROOT_PASSWORD}" "${DB_NAME}" | gzip > "${OUTPUT}"
chmod 600 "${OUTPUT}"
echo "Backup creado: ${OUTPUT}"
