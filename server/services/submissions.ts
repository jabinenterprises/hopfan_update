import crypto from "crypto";
import { pool } from "../config/db";
import { recordAudit } from "./audit";

export type SubmissionType = "contact" | "prayer";
export type SubmissionStatus = "new" | "in-review" | "responded" | "archived";

export interface Submission {
  id: string;
  type: SubmissionType;
  name: string;
  email?: string;
  phone?: string;
  subject?: string;
  message: string;
  confidential?: boolean;
  status: SubmissionStatus;
  read: boolean;
  internalNotes: string;
  createdAt: string;
}

export interface ContactInput {
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
}

export interface PrayerInput {
  name: string;
  contact?: string;
  request: string;
  confidential?: boolean;
}

export interface SubmissionListOptions {
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

function dbStatusToClient(status: string): SubmissionStatus {
  if (status === "in_review") return "in-review";
  return status as SubmissionStatus;
}

function clientStatusToDb(status: string): string {
  if (status === "in-review") return "in_review";
  return status;
}

export async function submitContact(input: ContactInput): Promise<Submission> {
  const id = crypto.randomUUID();
  const name = (input.name || "").trim();
  const email = (input.email || "").trim().toLowerCase();
  const phone = (input.phone || "").trim();
  const subject = (input.subject || "").trim();
  const message = (input.message || "").trim();

  await pool.query(
    `INSERT INTO contact_messages (id, name, email, phone, subject, message_text, status, is_read, internal_notes)
     VALUES (?, ?, ?, ?, ?, ?, 'new', FALSE, '')`,
    [id, name, email, phone || null, subject || null, message]
  );

  return {
    id,
    type: "contact",
    name,
    email,
    phone,
    subject,
    message,
    status: "new",
    read: false,
    internalNotes: "",
    createdAt: new Date().toISOString(),
  };
}

export async function submitPrayer(input: PrayerInput): Promise<Submission> {
  const id = crypto.randomUUID();
  const name = (input.name || "").trim();
  const contact = (input.contact || "").trim();
  const request = (input.request || "").trim();
  const confidential = Boolean(input.confidential);

  await pool.query(
    `INSERT INTO prayer_requests (id, name, contact_text, request_text, confidential, status, is_read, internal_notes)
     VALUES (?, ?, ?, ?, ?, 'new', FALSE, '')`,
    [id, name, contact || null, request, confidential]
  );

  return {
    id,
    type: "prayer",
    name,
    email: contact,
    message: request,
    confidential,
    status: "new",
    read: false,
    internalNotes: "",
    createdAt: new Date().toISOString(),
  };
}

export async function listSubmissions(
  type: SubmissionType,
  options: SubmissionListOptions = {}
): Promise<{ data: Submission[]; meta: { page: number; pageSize: number; total: number; totalPages: number } }> {
  const page = Math.max(1, Number(options.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(options.pageSize) || 50));
  const offset = (page - 1) * pageSize;
  const search = options.search ? `%${options.search.trim()}%` : null;
  const statusFilter = options.status ? clientStatusToDb(options.status) : null;

  if (type === "contact") {
    let whereClauses: string[] = [];
    const params: any[] = [];

    if (statusFilter) {
      whereClauses.push("status = ?");
      params.push(statusFilter);
    }

    if (search) {
      whereClauses.push("(name LIKE ? OR email LIKE ? OR subject LIKE ? OR message_text LIKE ?)");
      params.push(search, search, search, search);
    }

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const [countRows] = await pool.query<any[]>(
      `SELECT COUNT(*) AS total FROM contact_messages ${whereSql}`,
      params
    );
    const total = countRows[0]?.total || 0;

    const [rows] = await pool.query<any[]>(
      `SELECT id, name, email, phone, subject, message_text, status, is_read, internal_notes, created_at
       FROM contact_messages
       ${whereSql}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    const data: Submission[] = rows.map((r) => ({
      id: r.id,
      type: "contact",
      name: r.name,
      email: r.email,
      phone: r.phone || undefined,
      subject: r.subject || undefined,
      message: r.message_text,
      status: dbStatusToClient(r.status),
      read: Boolean(r.is_read),
      internalNotes: r.internal_notes || "",
      createdAt: new Date(r.created_at).toISOString(),
    }));

    return {
      data,
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize) || 1,
      },
    };
  } else {
    let whereClauses: string[] = [];
    const params: any[] = [];

    if (statusFilter) {
      whereClauses.push("status = ?");
      params.push(statusFilter);
    }

    if (search) {
      whereClauses.push("(name LIKE ? OR contact_text LIKE ? OR request_text LIKE ?)");
      params.push(search, search, search);
    }

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const [countRows] = await pool.query<any[]>(
      `SELECT COUNT(*) AS total FROM prayer_requests ${whereSql}`,
      params
    );
    const total = countRows[0]?.total || 0;

    const [rows] = await pool.query<any[]>(
      `SELECT id, name, contact_text, request_text, confidential, status, is_read, internal_notes, created_at
       FROM prayer_requests
       ${whereSql}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    const data: Submission[] = rows.map((r) => ({
      id: r.id,
      type: "prayer",
      name: r.name,
      email: r.contact_text || undefined,
      message: r.request_text,
      confidential: Boolean(r.confidential),
      status: dbStatusToClient(r.status),
      read: Boolean(r.is_read),
      internalNotes: r.internal_notes || "",
      createdAt: new Date(r.created_at).toISOString(),
    }));

    return {
      data,
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize) || 1,
      },
    };
  }
}

export async function updateSubmission(
  id: string,
  patch: Partial<Submission>,
  actorUserId?: string
): Promise<Submission | null> {
  // Check contact_messages
  const [contactRows] = await pool.query<any[]>(
    "SELECT * FROM contact_messages WHERE id = ?",
    [id]
  );

  if (contactRows && contactRows.length > 0) {
    const existing = contactRows[0];
    const newStatus = patch.status ? clientStatusToDb(patch.status) : existing.status;
    const newRead = patch.read !== undefined ? (patch.read ? 1 : 0) : existing.is_read;
    const newNotes = patch.internalNotes !== undefined ? patch.internalNotes : existing.internal_notes;

    await pool.query(
      `UPDATE contact_messages
       SET status = ?, is_read = ?, internal_notes = ?, updated_at = CURRENT_TIMESTAMP(6)
       WHERE id = ?`,
      [newStatus, newRead, newNotes, id]
    );

    await recordAudit(actorUserId || null, "update", "contact_messages", id, {
      status: newStatus,
      read: newRead,
    });

    return {
      id,
      type: "contact",
      name: existing.name,
      email: existing.email,
      phone: existing.phone || undefined,
      subject: existing.subject || undefined,
      message: existing.message_text,
      status: dbStatusToClient(newStatus),
      read: Boolean(newRead),
      internalNotes: newNotes,
      createdAt: new Date(existing.created_at).toISOString(),
    };
  }

  // Check prayer_requests
  const [prayerRows] = await pool.query<any[]>(
    "SELECT * FROM prayer_requests WHERE id = ?",
    [id]
  );

  if (prayerRows && prayerRows.length > 0) {
    const existing = prayerRows[0];
    const newStatus = patch.status ? clientStatusToDb(patch.status) : existing.status;
    const newRead = patch.read !== undefined ? (patch.read ? 1 : 0) : existing.is_read;
    const newNotes = patch.internalNotes !== undefined ? patch.internalNotes : existing.internal_notes;

    await pool.query(
      `UPDATE prayer_requests
       SET status = ?, is_read = ?, internal_notes = ?, updated_at = CURRENT_TIMESTAMP(6)
       WHERE id = ?`,
      [newStatus, newRead, newNotes, id]
    );

    await recordAudit(actorUserId || null, "update", "prayer_requests", id, {
      status: newStatus,
      read: newRead,
    });

    return {
      id,
      type: "prayer",
      name: existing.name,
      email: existing.contact_text || undefined,
      message: existing.request_text,
      confidential: Boolean(existing.confidential),
      status: dbStatusToClient(newStatus),
      read: Boolean(newRead),
      internalNotes: newNotes,
      createdAt: new Date(existing.created_at).toISOString(),
    };
  }

  return null;
}
