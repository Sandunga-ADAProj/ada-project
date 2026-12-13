import { ensureSchema, getSql, readJsonBody } from "./_db.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  const sql = getSql();
  if (!sql) {
    // Graceful fallback when DATABASE_URL is not yet configured
    if (req.method === "GET") {
      return res.status(200).json({ ok: true, connected: false, state: {} });
    }
    return res.status(200).json({ ok: true, connected: false });
  }

  try {
    await ensureSchema(sql);

    if (req.method === "GET") {
      const rows = await sql`SELECT key, value FROM sandunga_state`;
      const state = {};
      for (const row of rows) {
        state[row.key] = row.value;
      }
      return res.status(200).json({ ok: true, connected: true, state });
    }

    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const role = typeof body.role === "string" ? body.role.slice(0, 32) : null;

      if (typeof body.deleteKey === "string" && body.deleteKey.length > 0) {
        await sql`DELETE FROM sandunga_state WHERE key = ${body.deleteKey}`;
        await sql`
          INSERT INTO sandunga_audit_log (actor_role, key_name, action)
          VALUES (${role}, ${body.deleteKey}, 'DELETE')
        `;
        return res.status(200).json({ ok: true, connected: true });
      }

      if (typeof body.key === "string" && body.key.length > 0) {
        const jsonValue = JSON.stringify(body.value ?? null);
        await sql`
          INSERT INTO sandunga_state (key, value, updated_at)
          VALUES (${body.key}, ${jsonValue}::jsonb, NOW())
          ON CONFLICT (key)
          DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
        `;
        await sql`
          INSERT INTO sandunga_audit_log (actor_role, key_name, action)
          VALUES (${role}, ${body.key}, 'UPSERT')
        `;
        return res.status(200).json({ ok: true, connected: true });
      }

      return res.status(400).json({ ok: false, error: "Missing key or deleteKey" });
    }

    if (req.method === "DELETE") {
      await sql`TRUNCATE TABLE sandunga_state`;
      await sql`
        INSERT INTO sandunga_audit_log (actor_role, key_name, action)
        VALUES ('system', '*', 'RESET')
      `;
      return res.status(200).json({ ok: true, connected: true, reset: true });
    }

    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (err) {
    console.error("State API error:", err);
    return res.status(500).json({ ok: false, error: "Database error" });
  }
}
