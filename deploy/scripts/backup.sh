#!/usr/bin/env bash
# দৈনিক MongoDB ব্যাকআপ (mongodump, gzip আর্কাইভ) + পুরনো ফাইল মোছা।
# চালানো (হোস্ট থেকে): deploy/scripts/backup.sh     cron উদাহরণ: 30 2 * * * /opt/diagnostic-saas/deploy/scripts/backup.sh >> /var/log/diag-backup.log 2>&1
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$DEPLOY_DIR/../backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
ENV_FILE="${ENV_FILE:-$DEPLOY_DIR/.env.production}"

# shellcheck disable=SC1090
set -a; source "$ENV_FILE"; set +a
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
FILE="$BACKUP_DIR/${MONGODB_DB}-${STAMP}.archive.gz"
TMP="$FILE.partial"

cd "$DEPLOY_DIR"
# কন্টেইনারের ভেতরে dump; পাসওয়ার্ড কমান্ড-লাইনে নয়, URI env দিয়ে
docker compose --env-file "$ENV_FILE" exec -T mongo sh -c \
  'mongodump --quiet --uri "mongodb://$MONGO_INITDB_ROOT_USERNAME:$MONGO_INITDB_ROOT_PASSWORD@localhost:27017/?authSource=admin" --db "$MONGODB_DB" --archive --gzip' > "$TMP"

# যাচাই: খালি নয় ও gzip অক্ষত, তারপরই চূড়ান্ত নাম (আধা-ফাইল কখনো ব্যাকআপ হিসেবে থাকে না)
[ -s "$TMP" ] || { echo "ব্যাকআপ খালি, বাতিল" >&2; rm -f "$TMP"; exit 1; }
gzip -t "$TMP" || { echo "gzip নষ্ট, বাতিল" >&2; rm -f "$TMP"; exit 1; }
mv "$TMP" "$FILE"
chmod 600 "$FILE"
echo "$(date -Is) ব্যাকআপ ঠিক আছে: $FILE ($(du -h "$FILE" | cut -f1))"

# রিটেনশন
find "$BACKUP_DIR" -name "${MONGODB_DB}-*.archive.gz" -type f -mtime +"$RETENTION_DAYS" -print -delete

# ঐচ্ছিক অফসাইট কপি (একই সার্ভারে থাকা ব্যাকআপ সার্ভার নষ্ট হলে হারায়): উদাহরণ
#   rclone copy "$FILE" remote:diagnostic-backups/   অথবা   rsync -a "$FILE" user@other-host:/backups/
