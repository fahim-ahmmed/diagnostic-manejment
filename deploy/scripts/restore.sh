#!/usr/bin/env bash
# রিস্টোর: deploy/scripts/restore.sh <ব্যাকআপ-ফাইল> [--yes]
# সতর্কতা: বর্তমান ডাটাবেসের ডেটা ব্যাকআপের ডেটা দিয়ে বদলে যায় (--drop)। আগে অ্যাপ বন্ধ করুন।
set -euo pipefail
FILE="${1:?ব্যবহার: restore.sh <file.archive.gz> [--yes]}"
[ -f "$FILE" ] || { echo "ফাইল নেই: $FILE" >&2; exit 1; }
gzip -t "$FILE"

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$DEPLOY_DIR/.env.production}"
set -a; source "$ENV_FILE"; set +a

if [ "${2:-}" != "--yes" ]; then
  read -r -p "'$MONGODB_DB' এর বর্তমান ডেটা মুছে ব্যাকআপ থেকে ফেরাবেন? (yes লিখুন): " ans
  [ "$ans" = "yes" ] || { echo "বাতিল"; exit 1; }
fi

cd "$DEPLOY_DIR"
docker compose --env-file "$ENV_FILE" stop app
docker compose --env-file "$ENV_FILE" exec -T mongo sh -c \
  'mongorestore --quiet --uri "mongodb://$MONGO_INITDB_ROOT_USERNAME:$MONGO_INITDB_ROOT_PASSWORD@localhost:27017/?authSource=admin" --nsInclude "$MONGODB_DB.*" --drop --archive --gzip' < "$FILE"
docker compose --env-file "$ENV_FILE" run --rm tools node deploy/scripts/sync-indexes.mjs || true
docker compose --env-file "$ENV_FILE" start app
echo "রিস্টোর শেষ। https://\$ADMIN_HOST এ ঢুকে যাচাই করুন।"
