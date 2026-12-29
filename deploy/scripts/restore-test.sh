#!/usr/bin/env bash
# ব্যাকআপ আসলেই ফেরানো যায় কিনা পরীক্ষা: আলাদা অস্থায়ী ডাটাবেসে (restore_test) ফেরায়, সংখ্যা মেলায়, তারপর মুছে দেয়।
# লাইভ ডাটাবেসে হাত দেয় না। মাসে একবার চালান: deploy/scripts/restore-test.sh [ফাইল] (ফাইল না দিলে সবচেয়ে নতুনটা)
set -euo pipefail
DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$DEPLOY_DIR/.env.production}"
set -a; source "$ENV_FILE"; set +a
BACKUP_DIR="${BACKUP_DIR:-$DEPLOY_DIR/../backups}"
FILE="${1:-$(ls -1t "$BACKUP_DIR"/${MONGODB_DB}-*.archive.gz 2>/dev/null | head -1)}"
[ -n "$FILE" ] && [ -f "$FILE" ] || { echo "কোনো ব্যাকআপ পাওয়া যায়নি" >&2; exit 1; }
gzip -t "$FILE"
echo "পরীক্ষা: $FILE"

cd "$DEPLOY_DIR"
MX() { docker compose --env-file "$ENV_FILE" exec -T mongo sh -c "$1"; }
URI='mongodb://$MONGO_INITDB_ROOT_USERNAME:$MONGO_INITDB_ROOT_PASSWORD@localhost:27017/?authSource=admin'

MX "mongosh --quiet \"$URI\" --eval 'db.getSiblingDB(\"restore_test\").dropDatabase()'" >/dev/null
docker compose --env-file "$ENV_FILE" exec -T mongo sh -c \
  "mongorestore --quiet --uri \"$URI\" --nsFrom \"\$MONGODB_DB.*\" --nsTo 'restore_test.*' --archive --gzip" < "$FILE"

COUNT_JS='["clinics","user","patients","invoices"].map(c=>c+"="+db.getCollection(c).countDocuments({})).join(" ")'
LIVE=$(MX "mongosh --quiet \"$URI\" --eval 'db=db.getSiblingDB(process.env.MONGODB_DB); print($COUNT_JS)'")
REST=$(MX "mongosh --quiet \"$URI\" --eval 'db=db.getSiblingDB(\"restore_test\"); print($COUNT_JS)'")
echo "লাইভ    : $LIVE"
echo "রিস্টোর : $REST"
MX "mongosh --quiet \"$URI\" --eval 'db.getSiblingDB(\"restore_test\").dropDatabase()'" >/dev/null

# ব্যাকআপ নেওয়ার পর লাইভে নতুন ডেটা এলে সংখ্যা সামান্য বাড়তে পারে; রিস্টোরে clinics/user শূন্য হলে ব্যর্থ
case "$REST" in *"clinics=0 "*|*"user=0 "*) echo "ব্যর্থ: রিস্টোর করা ডেটা ফাঁকা" >&2; exit 1;; esac
echo "সফল: ব্যাকআপ ফেরানো যায়"
