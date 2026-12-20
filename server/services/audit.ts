import { pool } from "../config/db";

export interface AuditLogItem {
  id: string;
  actor: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export async function recordAudit(
  actorUserId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  summary: Record<string, unknown>
): Promise<void> {
  try {
    // Sanitize summary to never include sensitive fields
    const sanitized = { ...summary };
    delete sanitized.password;
    delete sanitized.password_hash;
    delete sanitized.token;
    delete sanitized.secret;

    await pool.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, summary_json)
       VALUES (?, ?, ?, ?, ?)`,
      [actorUserId, action, entityType, entityId, JSON.stringify(sanitized)]
    );
  } catch (error) {
    console.error("Failed to record audit log:", error);
  }
}

export async function listAuditLogs(limit: number = 50): Promise<AuditLogItem[]> {
  const [rows] = await pool.query<any[]>(
    `SELECT a.id, a.action, a.entity_type, a.entity_id, a.summary_json, a.created_at,
            COALESCE(u.display_name, 'System') AS actor_name
     FROM audit_logs a
     LEFT JOIN users u ON a.actor_user_id = u.id
     ORDER BY a.created_at DESC
     LIMIT ?`,
    [limit]
  );

  return rows.map((r) => {
    let summaryText = "";
    if (typeof r.summary_json === "string") {
      try {
        const parsed = JSON.parse(r.summary_json);
        summaryText = parsed.summary || parsed.title || parsed.action || `${r.action} on ${r.entity_type}`;
      } catch {
        summaryText = r.summary_json;
      }
    } else if (r.summary_json && typeof r.summary_json === "object") {
      summaryText = r.summary_json.summary || r.summary_json.title || `${r.action} on ${r.entity_type}`;
    }

    return {
      id: String(r.id),
      actor: r.actor_name,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      summary: summaryText || `${r.action} on ${r.entity_type} ${r.entity_id}`,
      createdAt: new Date(r.created_at).toISOString(),
    };
  });
}
