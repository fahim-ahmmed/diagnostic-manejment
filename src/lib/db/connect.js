import mongoose from "mongoose";

const cached = (globalThis.__mongooseCache ??= { conn: null, promise: null });

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI সেট করা নেই (.env.local দেখুন)");

  if (cached.conn) return cached.conn;
  if (!cached.promise) {
    cached.promise = mongoose.connect(uri, {
      dbName: process.env.MONGODB_DB || "diagnostic_saas",
      bufferCommands: false,
    });
  }
  try {
    cached.conn = await cached.promise;
  } catch (err) {
    cached.promise = null;
    throw err;
  }
  return cached.conn;
}

/** Mongoose কানেকশনের native Db (Better Auth এর user কালেকশনে সরাসরি লেখার জন্য) */
export async function getNativeDb() {
  const m = await connectDB();
  return m.connection.db;
}
