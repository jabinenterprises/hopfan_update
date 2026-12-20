import crypto from "crypto";
import { pool } from "../config/db";
import { recordAudit } from "./audit";
import { deleteVideoFile } from "./videoStorage";
import { deleteThumbnailFile } from "./thumbnailService";
import { deleteImageFile } from "./imageStorage";

export type ContentType =
  | "sermons"
  | "ministries"
  | "events"
  | "leadership"
  | "history"
  | "community";

export type PublishStatus = "draft" | "published" | "archived";

export interface ContentRecord {
  id: string;
  type: ContentType;
  title: string;
  slug: string;
  summary: string;
  image?: string;
  status: PublishStatus;
  date?: string;
  speaker?: string;
  category?: string;
  scripture?: string;
  location?: string;
  displayOrder?: number;
  videoUrl?: string;
  videoFileName?: string;
  videoSizeBytes?: number;
  videoMimeType?: string;
  updatedAt: string;
}

export interface ListOptions {
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
  publicOnly?: boolean;
}

function slugify(val: string): string {
  return (val || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Normalizes any incoming date (Date, string in YYYY-MM-DD or DD-MM-YYYY)
 * to DD-MM-YYYY format. Preserves 4-digit years (e.g. "2005") and custom milestones.
 */
export function formatToDDMMYYYY(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) return trimmed;
    if (/^\d{4}$/.test(trimmed)) return trimmed;

    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      const [, y, m, d] = isoMatch;
      return `${d}-${m}-${y}`;
    }

    const slashMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (slashMatch) {
      const [, d, m, y] = slashMatch;
      return `${d}-${m}-${y}`;
    }

    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      const day = String(parsed.getUTCDate()).padStart(2, "0");
      const month = String(parsed.getUTCMonth() + 1).padStart(2, "0");
      const year = parsed.getUTCFullYear();
      return `${day}-${month}-${year}`;
    }
    return trimmed;
  }
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return undefined;
    const day = String(val.getUTCDate()).padStart(2, "0");
    const month = String(val.getUTCMonth() + 1).padStart(2, "0");
    const year = val.getUTCFullYear();
    return `${day}-${month}-${year}`;
  }
  return undefined;
}

export function normalizeDateInput(val: unknown): string | null {
  if (!val || typeof val !== "string") return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  const formatted = formatToDDMMYYYY(trimmed);
  return formatted || trimmed;
}

export async function listContent(
  type: ContentType,
  options: ListOptions = {}
): Promise<{ data: ContentRecord[]; meta: { page: number; pageSize: number; total: number; totalPages: number } }> {
  const page = Math.max(1, Number(options.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(options.pageSize) || 20));
  const offset = (page - 1) * pageSize;
  const search = options.search ? `%${options.search.trim()}%` : null;
  const status = options.status || (options.publicOnly ? "published" : null);

  if (type === "community") {
    // Gallery items for community
    let whereClauses = ["gallery_type = 'community'"];
    const params: any[] = [];

    if (options.publicOnly) {
      whereClauses.push("status = 'published'");
    } else if (status) {
      whereClauses.push("status = ?");
      params.push(status);
    }

    if (search) {
      whereClauses.push("(caption LIKE ? OR alt_text LIKE ?)");
      params.push(search, search);
    }

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const [countRows] = await pool.query<any[]>(
      `SELECT COUNT(*) AS total FROM gallery_items ${whereSql}`,
      params
    );
    const total = countRows[0]?.total || 0;

    const [rows] = await pool.query<any[]>(
      `SELECT id, image_url, caption, alt_text, display_order, status, updated_at
       FROM gallery_items
       ${whereSql}
       ORDER BY display_order ASC, created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    const data: ContentRecord[] = rows.map((r, i) => ({
      id: r.id,
      type: "community",
      title: r.caption || `Community impact photograph ${i + 1}`,
      slug: slugify(r.caption || `community-impact-${i + 1}`),
      summary: r.alt_text || r.caption || "Community impact photograph",
      image: r.image_url,
      status: r.status,
      displayOrder: r.display_order,
      updatedAt: new Date(r.updated_at).toISOString(),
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

  // Singular enum mapping for content_items
  const enumTypeMap: Record<string, string> = {
    sermons: "sermon",
    ministries: "ministry",
    events: "event",
    leadership: "leadership",
    history: "history",
  };
  const dbContentType = enumTypeMap[type] || "sermon";

  let whereClauses = ["c.content_type = ?"];
  const params: any[] = [dbContentType];

  if (options.publicOnly) {
    whereClauses.push("c.status = 'published'");
  } else if (status) {
    whereClauses.push("c.status = ?");
    params.push(status);
  }

  if (search) {
    whereClauses.push("(c.title LIKE ? OR c.summary LIKE ?)");
    params.push(search, search);
  }

  const whereSql = `WHERE ${whereClauses.join(" AND ")}`;

  const [countRows] = await pool.query<any[]>(
    `SELECT COUNT(*) AS total FROM content_items c ${whereSql}`,
    params
  );
  const total = countRows[0]?.total || 0;

  // Join type-specific table
  let joinSql = "";
  let selectExtra = "";
  let orderSql = "ORDER BY c.created_at DESC";

  if (type === "sermons") {
    joinSql = "LEFT JOIN sermons s ON c.id = s.content_id";
    selectExtra = ", s.speaker, s.sermon_date, s.scripture, s.category, s.video_url, s.video_file_name, s.video_size_bytes, s.video_mime_type, s.audio_url";
    orderSql = "ORDER BY COALESCE(STR_TO_DATE(s.sermon_date, '%d-%m-%Y'), STR_TO_DATE(s.sermon_date, '%Y-%m-%d'), c.created_at) DESC";
  } else if (type === "ministries") {
    joinSql = "LEFT JOIN ministries m ON c.id = m.content_id";
    selectExtra = ", m.audience, m.meeting_info, m.icon_emoji, m.display_order";
    orderSql = "ORDER BY m.display_order ASC, c.created_at DESC";
  } else if (type === "events") {
    joinSql = "LEFT JOIN events e ON c.id = e.content_id";
    selectExtra = ", e.starts_at, e.ends_at, e.location, e.speaker, e.category, e.registration_url";
    orderSql = "ORDER BY COALESCE(e.starts_at, c.created_at) ASC";
  } else if (type === "leadership") {
    joinSql = "LEFT JOIN leadership_profiles l ON c.id = l.content_id";
    selectExtra = ", l.approved_title, l.biography, l.ministry_focus, l.display_order";
    orderSql = "ORDER BY l.display_order ASC, c.created_at DESC";
  } else if (type === "history") {
    joinSql = "LEFT JOIN history_milestones h ON c.id = h.content_id";
    selectExtra = ", h.display_year, h.verified_date, h.display_order";
    orderSql = "ORDER BY h.display_order ASC, c.created_at DESC";
  }

  const querySql = `
    SELECT c.id, c.content_type, c.slug, c.title, c.summary, c.status, c.image_url, c.updated_at
           ${selectExtra}
    FROM content_items c
    ${joinSql}
    ${whereSql}
    ${orderSql}
    LIMIT ? OFFSET ?
  `;

  const [rows] = await pool.query<any[]>(querySql, [...params, pageSize, offset]);

  const data: ContentRecord[] = rows.map((r) => {
    let dateStr = undefined;
    let speaker = undefined;
    let category = undefined;
    let scripture = undefined;
    let location = undefined;
    let displayOrder = undefined;

    let videoUrl = undefined;
    let videoFileName = undefined;
    let videoSizeBytes = undefined;
    let videoMimeType = undefined;

    if (type === "sermons") {
      dateStr = formatToDDMMYYYY(r.sermon_date);
      speaker = r.speaker;
      category = r.category;
      scripture = r.scripture;
      videoUrl = r.video_url || undefined;
      videoFileName = r.video_file_name || undefined;
      videoSizeBytes = r.video_size_bytes ? Number(r.video_size_bytes) : undefined;
      videoMimeType = r.video_mime_type || undefined;
    } else if (type === "ministries") {
      category = r.audience;
      displayOrder = r.display_order;
    } else if (type === "events") {
      dateStr = formatToDDMMYYYY(r.starts_at) || (r.starts_at ? new Date(r.starts_at).toISOString().split("T")[0] : undefined);
      speaker = r.speaker;
      category = r.category;
      location = r.location;
    } else if (type === "leadership") {
      category = r.approved_title;
      displayOrder = r.display_order;
    } else if (type === "history") {
      dateStr = formatToDDMMYYYY(r.verified_date || r.display_year);
      displayOrder = r.display_order;
    }

    return {
      id: r.id,
      type,
      title: r.title,
      slug: r.slug,
      summary: r.summary,
      image: r.image_url,
      status: r.status,
      date: dateStr,
      speaker,
      category,
      scripture,
      location,
      displayOrder,
      videoUrl,
      videoFileName,
      videoSizeBytes,
      videoMimeType,
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  });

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

export async function createContent(
  input: Omit<ContentRecord, "id" | "updatedAt">,
  actorUserId?: string
): Promise<ContentRecord> {
  const id = crypto.randomUUID();
  let slug = input.slug || slugify(input.title) || id;
  const status = input.status || "draft";
  const publishedAt = status === "published" ? new Date() : null;

  if (input.type === "community") {
    await pool.query(
      `INSERT INTO gallery_items (id, gallery_type, image_url, caption, alt_text, display_order, status, published_at)
       VALUES (?, 'community', ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.image || "",
        input.title || "",
        input.summary || "",
        input.displayOrder || 0,
        status,
        publishedAt,
      ]
    );

    await recordAudit(actorUserId || null, "create", "gallery_items", id, {
      title: input.title,
      type: "community",
    });

    return {
      id,
      type: "community",
      title: input.title,
      slug,
      summary: input.summary,
      image: input.image,
      status,
      displayOrder: input.displayOrder,
      updatedAt: new Date().toISOString(),
    };
  }

  const enumTypeMap: Record<string, string> = {
    sermons: "sermon",
    ministries: "ministry",
    events: "event",
    leadership: "leadership",
    history: "history",
  };
  const dbContentType = enumTypeMap[input.type] || "sermon";

  // Check for slug collision and append short suffix if needed
  const [existingSlug] = await pool.query<any[]>(
    "SELECT id FROM content_items WHERE content_type = ? AND slug = ?",
    [dbContentType, slug]
  );
  if (existingSlug && existingSlug.length > 0) {
    slug = `${slug}-${id.slice(0, 8)}`;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      `INSERT INTO content_items (id, content_type, slug, title, summary, status, image_url, published_at, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        dbContentType,
        slug,
        input.title,
        input.summary || "",
        status,
        input.image || null,
        publishedAt,
        actorUserId || null,
        actorUserId || null,
      ]
    );

    if (input.type === "sermons") {
      const sermonDate = normalizeDateInput(input.date);
      await conn.query(
        `INSERT INTO sermons (content_id, speaker, sermon_date, scripture, category, video_url, video_file_name, video_size_bytes, video_mime_type)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.speaker || "",
          sermonDate,
          input.scripture || null,
          input.category || null,
          input.videoUrl || null,
          input.videoFileName || null,
          input.videoSizeBytes || null,
          input.videoMimeType || null,
        ]
      );
    } else if (input.type === "ministries") {
      await conn.query(
        `INSERT INTO ministries (content_id, audience, display_order)
         VALUES (?, ?, ?)`,
        [id, input.category || null, input.displayOrder || 0]
      );
    } else if (input.type === "events") {
      await conn.query(
        `INSERT INTO events (content_id, location, speaker, category)
         VALUES (?, ?, ?, ?)`,
        [id, input.location || null, input.speaker || null, input.category || null]
      );
    } else if (input.type === "leadership") {
      await conn.query(
        `INSERT INTO leadership_profiles (content_id, approved_title, biography, display_order)
         VALUES (?, ?, ?, ?)`,
        [id, input.category || input.title, input.summary || "", input.displayOrder || 0]
      );
    } else if (input.type === "history") {
      const historyDate = normalizeDateInput(input.date);
      await conn.query(
        `INSERT INTO history_milestones (content_id, verified_date, display_year, display_order)
         VALUES (?, ?, ?, ?)`,
        [id, historyDate, historyDate, input.displayOrder || 0]
      );
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  await recordAudit(actorUserId || null, "create", dbContentType, id, {
    title: input.title,
    type: input.type,
  });

  return {
    id,
    ...input,
    slug,
    status,
    updatedAt: new Date().toISOString(),
  };
}

export async function updateContent(
  id: string,
  patch: Partial<ContentRecord>,
  actorUserId?: string
): Promise<ContentRecord | null> {
  // Check if it's in gallery_items (community)
  const [galleryRows] = await pool.query<any[]>(
    "SELECT * FROM gallery_items WHERE id = ?",
    [id]
  );

  if (galleryRows && galleryRows.length > 0) {
    const existing = galleryRows[0];
    const newCaption = patch.title !== undefined ? patch.title : existing.caption;
    const newAlt = patch.summary !== undefined ? patch.summary : existing.alt_text;
    const newImage = patch.image !== undefined ? patch.image : existing.image_url;
    const newStatus = patch.status !== undefined ? patch.status : existing.status;
    const newOrder = patch.displayOrder !== undefined ? patch.displayOrder : existing.display_order;

    await pool.query(
      `UPDATE gallery_items
       SET caption = ?, alt_text = ?, image_url = ?, status = ?, display_order = ?, updated_at = CURRENT_TIMESTAMP(6)
       WHERE id = ?`,
      [newCaption, newAlt, newImage, newStatus, newOrder, id]
    );

    // Delete replaced local image only AFTER the database update succeeds
    if (patch.image !== undefined && existing.image_url && existing.image_url !== patch.image && existing.image_url.includes("/api/v1/images/")) {
      deleteImageFile(existing.image_url);
    }

    await recordAudit(actorUserId || null, "update", "gallery_items", id, patch);

    return {
      id,
      type: "community",
      title: newCaption,
      slug: slugify(newCaption),
      summary: newAlt,
      image: newImage,
      status: newStatus,
      displayOrder: newOrder,
      updatedAt: new Date().toISOString(),
    };
  }

  // Check content_items
  const [contentRows] = await pool.query<any[]>(
    "SELECT * FROM content_items WHERE id = ?",
    [id]
  );

  if (!contentRows || contentRows.length === 0) {
    return null;
  }

  const existing = contentRows[0];
  const typeMapping: Record<string, ContentType> = {
    sermon: "sermons",
    ministry: "ministries",
    event: "events",
    leadership: "leadership",
    history: "history",
  };
  const frontendType = typeMapping[existing.content_type] || "sermons";

  // Track old local media to delete strictly AFTER DB commit succeeds
  let oldImageToDelete: string | null = null;
  let oldVideoToDelete: string | null = null;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const title = patch.title !== undefined ? patch.title : existing.title;
    const summary = patch.summary !== undefined ? patch.summary : existing.summary;
    const image = patch.image !== undefined ? patch.image : existing.image_url;
    const status = patch.status !== undefined ? patch.status : existing.status;
    const publishedAt = status === "published" && !existing.published_at ? new Date() : existing.published_at;

    // Defer cleanup of previously stored local thumbnail or image until commit succeeds
    if (patch.image !== undefined && existing.image_url && existing.image_url !== patch.image) {
      oldImageToDelete = existing.image_url;
    }

    await conn.query(
      `UPDATE content_items
       SET title = ?, summary = ?, image_url = ?, status = ?, published_at = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP(6)
       WHERE id = ?`,
      [title, summary, image, status, publishedAt, actorUserId || null, id]
    );

    if (existing.content_type === "sermon") {
      if (
        patch.speaker !== undefined ||
        patch.date !== undefined ||
        patch.scripture !== undefined ||
        patch.category !== undefined ||
        patch.videoUrl !== undefined ||
        patch.videoFileName !== undefined ||
        patch.videoSizeBytes !== undefined ||
        patch.videoMimeType !== undefined
      ) {
        // Defer removal of previous uploaded video until commit succeeds
        if (patch.videoUrl !== undefined) {
          const [oldRows] = await conn.query<any[]>(
            "SELECT video_url FROM sermons WHERE content_id = ?",
            [id]
          );
          const oldVideoUrl = oldRows?.[0]?.video_url;
          if (oldVideoUrl && oldVideoUrl !== patch.videoUrl && oldVideoUrl.includes("/api/v1/videos/")) {
            oldVideoToDelete = oldVideoUrl;
          }
        }

        const sermonDate = patch.date !== undefined ? normalizeDateInput(patch.date) : undefined;
        await conn.query(
          `UPDATE sermons
           SET speaker = COALESCE(?, speaker),
               sermon_date = CASE WHEN ? IS NOT NULL THEN ? ELSE sermon_date END,
               scripture = COALESCE(?, scripture),
               category = COALESCE(?, category),
               video_url = CASE WHEN ? IS NOT NULL THEN ? ELSE video_url END,
               video_file_name = CASE WHEN ? IS NOT NULL THEN ? ELSE video_file_name END,
               video_size_bytes = CASE WHEN ? IS NOT NULL THEN ? ELSE video_size_bytes END,
               video_mime_type = CASE WHEN ? IS NOT NULL THEN ? ELSE video_mime_type END
           WHERE content_id = ?`,
          [
            patch.speaker ?? null,
            patch.date !== undefined ? 1 : null,
            sermonDate,
            patch.scripture ?? null,
            patch.category ?? null,
            patch.videoUrl !== undefined ? 1 : null,
            patch.videoUrl || null,
            patch.videoFileName !== undefined ? 1 : null,
            patch.videoFileName || null,
            patch.videoSizeBytes !== undefined ? 1 : null,
            patch.videoSizeBytes || null,
            patch.videoMimeType !== undefined ? 1 : null,
            patch.videoMimeType || null,
            id,
          ]
        );
      }
    } else if (existing.content_type === "ministry") {
      if (patch.category !== undefined || patch.displayOrder !== undefined) {
        await conn.query(
          `UPDATE ministries
           SET audience = COALESCE(?, audience), display_order = COALESCE(?, display_order)
           WHERE content_id = ?`,
          [patch.category || null, patch.displayOrder ?? null, id]
        );
      }
    } else if (existing.content_type === "event") {
      if (patch.location !== undefined || patch.speaker !== undefined || patch.category !== undefined) {
        await conn.query(
          `UPDATE events
           SET location = COALESCE(?, location), speaker = COALESCE(?, speaker), category = COALESCE(?, category)
           WHERE content_id = ?`,
          [patch.location || null, patch.speaker || null, patch.category || null, id]
        );
      }
    } else if (existing.content_type === "leadership") {
      if (patch.category !== undefined || patch.summary !== undefined || patch.displayOrder !== undefined) {
        await conn.query(
          `UPDATE leadership_profiles
           SET approved_title = COALESCE(?, approved_title), biography = COALESCE(?, biography), display_order = COALESCE(?, display_order)
           WHERE content_id = ?`,
          [patch.category || null, patch.summary || null, patch.displayOrder ?? null, id]
        );
      }
    } else if (existing.content_type === "history") {
      if (patch.date !== undefined || patch.displayOrder !== undefined) {
        const historyDate = patch.date !== undefined ? normalizeDateInput(patch.date) : undefined;
        await conn.query(
          `UPDATE history_milestones
           SET verified_date = CASE WHEN ? IS NOT NULL THEN ? ELSE verified_date END,
               display_year = CASE WHEN ? IS NOT NULL THEN ? ELSE display_year END,
               display_order = COALESCE(?, display_order)
           WHERE content_id = ?`,
          [
            patch.date !== undefined ? 1 : null,
            historyDate,
            patch.date !== undefined ? 1 : null,
            historyDate,
            patch.displayOrder ?? null,
            id,
          ]
        );
      }
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  // Safely clean up replaced media files strictly AFTER database commit succeeded
  if (oldImageToDelete) {
    if (oldImageToDelete.includes("/api/v1/thumbnails/")) {
      deleteThumbnailFile(oldImageToDelete);
    }
    if (oldImageToDelete.includes("/api/v1/images/")) {
      deleteImageFile(oldImageToDelete);
    }
  }
  if (oldVideoToDelete) {
    deleteVideoFile(oldVideoToDelete);
  }

  await recordAudit(actorUserId || null, "update", existing.content_type, id, patch);

  // Return refreshed record
  const result = await listContent(frontendType, { pageSize: 500 });
  const updated = result.data.find((item) => item.id === id);
  return (
    updated || {
      id,
      type: frontendType,
      title: patch.title || existing.title,
      slug: existing.slug,
      summary: patch.summary || existing.summary,
      image: patch.image !== undefined ? patch.image : existing.image_url,
      status: patch.status || existing.status,
      videoUrl: patch.videoUrl,
      videoFileName: patch.videoFileName,
      videoSizeBytes: patch.videoSizeBytes,
      videoMimeType: patch.videoMimeType,
      updatedAt: new Date().toISOString(),
    }
  );
}

export async function deleteContent(id: string, actorUserId?: string): Promise<boolean> {
  // Check gallery_items first (defer file unlink until DB delete succeeds)
  const [galleryRows] = await pool.query<any[]>(
    "SELECT image_url FROM gallery_items WHERE id = ?",
    [id]
  );
  const [galleryRes] = await pool.query<any>(
    "DELETE FROM gallery_items WHERE id = ?",
    [id]
  );
  if (galleryRes.affectedRows > 0) {
    const imageUrl = galleryRows?.[0]?.image_url;
    if (imageUrl && imageUrl.includes("/api/v1/images/")) {
      deleteImageFile(imageUrl);
    }
    await recordAudit(actorUserId || null, "delete", "gallery_items", id, {});
    return true;
  }

  // Capture associated media URLs before deleting DB record
  const [sermonRows] = await pool.query<any[]>(
    "SELECT video_url FROM sermons WHERE content_id = ?",
    [id]
  );
  const [contentRows] = await pool.query<any[]>(
    "SELECT image_url FROM content_items WHERE id = ?",
    [id]
  );

  // Delete content_items first; only remove files if DB delete actually succeeded
  const [contentRes] = await pool.query<any>(
    "DELETE FROM content_items WHERE id = ?",
    [id]
  );
  if (contentRes.affectedRows > 0) {
    const videoUrl = sermonRows?.[0]?.video_url;
    if (videoUrl && videoUrl.includes("/api/v1/videos/")) {
      deleteVideoFile(videoUrl);
    }
    const imageUrl = contentRows?.[0]?.image_url;
    if (imageUrl && imageUrl.includes("/api/v1/thumbnails/")) {
      deleteThumbnailFile(imageUrl);
    }
    if (imageUrl && imageUrl.includes("/api/v1/images/")) {
      deleteImageFile(imageUrl);
    }
    await recordAudit(actorUserId || null, "delete", "content_items", id, {});
    return true;
  }

  return false;
}
