import { ensureSchema, getSql } from "./_db.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const sql = getSql();
  if (!sql) {
    return res.status(200).json({
      ok: true,
      connected: false,
      mode: "localStorage-fallback",
      reason: "DATABASE_URL is not configured"
    });
  }

  try {
    await ensureSchema(sql);
    const rows = await sql`SELECT NOW() AS server_time`;
    return res.status(200).json({
      ok: true,
      connected: true,
      database: "neon",
      serverTime: rows[0]?.server_time || null
    });
  } catch (err) {
    console.error("Health check failed:", err);
    return res.status(500).json({
      ok: false,
      connected: false,
      error: "Database connection failed"
    });
  }
}
