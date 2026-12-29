#!/bin/sh
# প্রথমবার ডাটাবেস তৈরির সময় চলে: অ্যাপের জন্য সীমিত অধিকারের ইউজার (root নয়)
mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin <<JS
db = db.getSiblingDB("$MONGODB_DB");
db.createUser({ user: "$MONGO_APP_USER", pwd: "$MONGO_APP_PASSWORD", roles: [{ role: "readWrite", db: "$MONGODB_DB" }] });
JS
