import { pool } from "../config/db";

export interface DashboardMetrics {
  totalContent: number;
  publishedSermons: number;
  publishedEvents: number;
  ministries: number;
  unreadContacts: number;
  newPrayerRequests: number;
}

export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  const [contentRows] = await pool.query<any[]>(
    "SELECT COUNT(*) AS total FROM content_items"
  );
  const [galleryRows] = await pool.query<any[]>(
    "SELECT COUNT(*) AS total FROM gallery_items"
  );
  const totalContent = (contentRows[0]?.total || 0) + (galleryRows[0]?.total || 0);

  const [sermonRows] = await pool.query<any[]>(
    "SELECT COUNT(*) AS total FROM content_items WHERE content_type = 'sermon' AND status = 'published'"
  );
  const publishedSermons = sermonRows[0]?.total || 0;

  const [eventRows] = await pool.query<any[]>(
    "SELECT COUNT(*) AS total FROM content_items WHERE content_type = 'event' AND status = 'published'"
  );
  const publishedEvents = eventRows[0]?.total || 0;

  const [ministryRows] = await pool.query<any[]>(
    "SELECT COUNT(*) AS total FROM content_items WHERE content_type = 'ministry'"
  );
  const ministries = ministryRows[0]?.total || 0;

  const [contactRows] = await pool.query<any[]>(
    "SELECT COUNT(*) AS total FROM contact_messages WHERE is_read = FALSE"
  );
  const unreadContacts = contactRows[0]?.total || 0;

  const [prayerRows] = await pool.query<any[]>(
    "SELECT COUNT(*) AS total FROM prayer_requests WHERE status = 'new'"
  );
  const newPrayerRequests = prayerRows[0]?.total || 0;

  return {
    totalContent,
    publishedSermons,
    publishedEvents,
    ministries,
    unreadContacts,
    newPrayerRequests,
  };
}
