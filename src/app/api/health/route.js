// স্বাস্থ্য পরীক্ষা (Docker healthcheck, আপটাইম মনিটর)। কোনো সংবেদনশীল তথ্য নেই, লগইন লাগে না।
import { connectDB } from "@/lib/db/connect.js";
import mongoose from "mongoose";


const startedAt = Date.now();

async function pingDb() {
  await connectDB();
  const ping = mongoose.connection.db.admin().ping();
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error("db ping timeout")), 3000));
  await Promise.race([ping, timeout]);
}

export async function GET() {
  const body = { ok: true, db: "up", uptimeSec: Math.round((Date.now() - startedAt) / 1000) };
  try {
    await pingDb();
    return Response.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[health] db error:", err?.message || err);
    return Response.json({ ...body, ok: false, db: "down" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
