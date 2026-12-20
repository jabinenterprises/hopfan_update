import crypto from "crypto";
import bcrypt from "bcryptjs";
import { pool } from "../config/db";
import { ministries, leadership, history } from "../../src/data/church";

async function runSeed() {
  console.log("[HOPFAN Seed] Starting database seeding...");

  // 1. Ensure roles exist
  console.log("[HOPFAN Seed] Seeding roles...");
  await pool.query(
    `INSERT INTO roles (id, name) VALUES (1, 'admin'), (2, 'member')
     ON DUPLICATE KEY UPDATE name = VALUES(name)`
  );

  // 2. Ensure initial administrator exists
  console.log("[HOPFAN Seed] Seeding default administrator account...");
  const adminEmail = "admin@hopfan.org";
  const defaultPassword = "Admin@Hopfan2025!";
  const passwordHash = await bcrypt.hash(defaultPassword, 10);
  const adminId = "11111111-1111-1111-1111-111111111111";

  const [existingUserRows] = await pool.query<any[]>(
    "SELECT id FROM users WHERE email = ?",
    [adminEmail]
  );

  let effectiveAdminId = adminId;
  if (!existingUserRows || existingUserRows.length === 0) {
    await pool.query(
      `INSERT INTO users (id, email, password_hash, display_name, is_active)
       VALUES (?, ?, ?, 'HOPFAN Administrator', TRUE)`,
      [adminId, adminEmail, passwordHash]
    );
    console.log(`[HOPFAN Seed] Created administrator: ${adminEmail}`);
  } else {
    effectiveAdminId = existingUserRows[0].id;
    // Update password hash to ensure known password for testing
    await pool.query(
      "UPDATE users SET password_hash = ?, is_active = TRUE WHERE id = ?",
      [passwordHash, effectiveAdminId]
    );
    console.log(`[HOPFAN Seed] Updated administrator password for: ${adminEmail}`);
  }

  // Grant admin role
  await pool.query(
    `INSERT INTO user_roles (user_id, role_id)
     VALUES (?, 1)
     ON DUPLICATE KEY UPDATE role_id = 1`,
    [effectiveAdminId]
  );

  // 3. Seed Ministries
  console.log("[HOPFAN Seed] Seeding ministries...");
  for (let i = 0; i < ministries.length; i++) {
    const item = ministries[i];
    const slug = item.id;
    const [existing] = await pool.query<any[]>(
      "SELECT id FROM content_items WHERE content_type = 'ministry' AND slug = ?",
      [slug]
    );

    let contentId = crypto.randomUUID();
    if (existing && existing.length > 0) {
      contentId = existing[0].id;
      await pool.query(
        `UPDATE content_items
         SET title = ?, summary = ?, image_url = ?, status = 'published'
         WHERE id = ?`,
        [item.name, item.description, item.image, contentId]
      );
      await pool.query(
        `UPDATE ministries
         SET audience = ?, meeting_info = ?, icon_emoji = ?, display_order = ?
         WHERE content_id = ?`,
        [item.audience, item.meetingInfo, item.icon, i + 1, contentId]
      );
    } else {
      await pool.query(
        `INSERT INTO content_items (id, content_type, slug, title, summary, status, image_url, published_at, created_by)
         VALUES (?, 'ministry', ?, ?, ?, 'published', ?, CURRENT_TIMESTAMP(6), ?)`,
        [contentId, slug, item.name, item.description, item.image, effectiveAdminId]
      );
      await pool.query(
        `INSERT INTO ministries (content_id, audience, meeting_info, icon_emoji, display_order)
         VALUES (?, ?, ?, ?, ?)`,
        [contentId, item.audience, item.meetingInfo, item.icon, i + 1]
      );
    }
  }

  // 4. Seed Leadership
  console.log("[HOPFAN Seed] Seeding leadership...");
  for (let i = 0; i < leadership.length; i++) {
    const item = leadership[i];
    const slug = item.id;
    const [existing] = await pool.query<any[]>(
      "SELECT id FROM content_items WHERE content_type = 'leadership' AND slug = ?",
      [slug]
    );

    let contentId = crypto.randomUUID();
    if (existing && existing.length > 0) {
      contentId = existing[0].id;
      await pool.query(
        `UPDATE content_items
         SET title = ?, summary = ?, image_url = ?, status = 'published'
         WHERE id = ?`,
        [item.name, item.bio, item.photo, contentId]
      );
      await pool.query(
        `UPDATE leadership_profiles
         SET approved_title = ?, biography = ?, ministry_focus = ?, display_order = ?
         WHERE content_id = ?`,
        [item.title, item.bio, item.ministryFocus, i + 1, contentId]
      );
    } else {
      await pool.query(
        `INSERT INTO content_items (id, content_type, slug, title, summary, status, image_url, published_at, created_by)
         VALUES (?, 'leadership', ?, ?, ?, 'published', ?, CURRENT_TIMESTAMP(6), ?)`,
        [contentId, slug, item.name, item.bio, item.photo, effectiveAdminId]
      );
      await pool.query(
        `INSERT INTO leadership_profiles (content_id, approved_title, biography, ministry_focus, display_order)
         VALUES (?, ?, ?, ?, ?)`,
        [contentId, item.title, item.bio, item.ministryFocus, i + 1]
      );
    }
  }

  // 5. Seed Events
  console.log("[HOPFAN Seed] Seeding events...");
  const sampleEvents = [
    {
      slug: "sunday-worship-service",
      title: "Sunday Worship Service",
      description: "Join us every Sunday for worship, prayer, the Word of God, and community. All are welcome.",
      image: "/images/podium.jpeg",
      location: "Mtwapa, Mombasa",
      speaker: "Apostle Stephen Karisa Iha",
      category: "Worship",
      startsAt: "2026-10-18 09:00:00",
      endsAt: "2026-10-18 15:00:00",
    },
    {
      slug: "womens-fellowship-gathering",
      title: "Women's Fellowship Gathering",
      description: "A time of prayer, encouragement, and growing together in faith. All women are welcome.",
      image: "/images/women-fellowship.jpeg",
      location: "Mtwapa, Mombasa",
      speaker: "Mama Bahati Mataza",
      category: "Women",
      startsAt: "2026-11-05 14:00:00",
      endsAt: "2026-11-05 17:00:00",
    },
    {
      slug: "jesus-in-the-village",
      title: "Jesus in the Village Crusade",
      description: "Our evangelistic village crusade bringing the good news of Jesus Christ to surrounding communities.",
      image: "/images/outreach.jpg",
      location: "Kilifi Region Villages",
      speaker: "Apostle Stephen Karisa Iha",
      category: "Outreach",
      startsAt: "2026-11-20 16:00:00",
      endsAt: "2026-11-20 19:30:00",
    },
  ];

  for (const ev of sampleEvents) {
    const [existing] = await pool.query<any[]>(
      "SELECT id FROM content_items WHERE content_type = 'event' AND slug = ?",
      [ev.slug]
    );

    let contentId = crypto.randomUUID();
    if (existing && existing.length > 0) {
      contentId = existing[0].id;
      await pool.query(
        `UPDATE content_items
         SET title = ?, summary = ?, image_url = ?, status = 'published'
         WHERE id = ?`,
        [ev.title, ev.description, ev.image, contentId]
      );
      await pool.query(
        `UPDATE events
         SET location = ?, speaker = ?, category = ?, starts_at = ?, ends_at = ?
         WHERE content_id = ?`,
        [ev.location, ev.speaker, ev.category, ev.startsAt, ev.endsAt, contentId]
      );
    } else {
      await pool.query(
        `INSERT INTO content_items (id, content_type, slug, title, summary, status, image_url, published_at, created_by)
         VALUES (?, 'event', ?, ?, ?, 'published', ?, CURRENT_TIMESTAMP(6), ?)`,
        [contentId, ev.slug, ev.title, ev.description, ev.image, effectiveAdminId]
      );
      await pool.query(
        `INSERT INTO events (content_id, location, speaker, category, starts_at, ends_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [contentId, ev.location, ev.speaker, ev.category, ev.startsAt, ev.endsAt]
      );
    }
  }

  // 6. Seed Sermons
  console.log("[HOPFAN Seed] Seeding sermons...");
  const sampleSermons = [
    {
      slug: "the-voice-crying-in-the-wilderness",
      title: "The Voice Crying in the Wilderness",
      speaker: "Apostle Stephen Karisa Iha",
      date: "20-09-2026",
      category: "Prepare the Way",
      scripture: "Luke 3:4–6",
      summary: "A powerful message on preparing the way for the Lord - leveling every valley so that all flesh may see the salvation of God.",
      image: "https://images.unsplash.com/photo-1504052434569-70ad5836ab65?w=600&h=340&fit=crop&auto=format",
    },
    {
      slug: "a-house-of-prayer-for-all-nations",
      title: "A House of Prayer for All Nations",
      speaker: "Apostle Stephen Karisa Iha",
      date: "27-09-2026",
      category: "Our Identity",
      scripture: "Isaiah 56:7",
      summary: "Understanding our identity as a house of prayer established for all nations - a place where every person encounters the living God.",
      image: "https://images.unsplash.com/photo-1438032005730-c779502df39b?w=600&h=340&fit=crop&auto=format",
    },
    {
      slug: "the-lord-is-here",
      title: "The Lord Is Here",
      speaker: "Apostle Stephen Karisa Iha",
      date: "04-10-2026",
      category: "Presence & Power",
      scripture: "Ezekiel 48:35",
      summary: "Jehovah Shammah: the abiding presence of God in our midst that changes everything.",
      image: "https://images.unsplash.com/photo-1507692049790-de58290a4334?w=600&h=340&fit=crop&auto=format",
    },
  ];

  for (const s of sampleSermons) {
    const [existing] = await pool.query<any[]>(
      "SELECT id FROM content_items WHERE content_type = 'sermon' AND slug = ?",
      [s.slug]
    );

    let contentId = crypto.randomUUID();
    if (existing && existing.length > 0) {
      contentId = existing[0].id;
      await pool.query(
        `UPDATE content_items
         SET title = ?, summary = ?, image_url = ?, status = 'published'
         WHERE id = ?`,
        [s.title, s.summary, s.image, contentId]
      );
      await pool.query(
        `UPDATE sermons
         SET speaker = ?, sermon_date = ?, scripture = ?, category = ?
         WHERE content_id = ?`,
        [s.speaker, s.date, s.scripture, s.category, contentId]
      );
    } else {
      await pool.query(
        `INSERT INTO content_items (id, content_type, slug, title, summary, status, image_url, published_at, created_by)
         VALUES (?, 'sermon', ?, ?, ?, 'published', ?, CURRENT_TIMESTAMP(6), ?)`,
        [contentId, s.slug, s.title, s.summary, s.image, effectiveAdminId]
      );
      await pool.query(
        `INSERT INTO sermons (content_id, speaker, sermon_date, scripture, category)
         VALUES (?, ?, ?, ?, ?)`,
        [contentId, s.speaker, s.date, s.scripture, s.category]
      );
    }
  }

  // 7. Seed History Milestones
  console.log("[HOPFAN Seed] Seeding history milestones...");
  for (let i = 0; i < history.length; i++) {
    const h = history[i];
    const slug = `history-${h.year.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${i + 1}`;
    const [existing] = await pool.query<any[]>(
      "SELECT id FROM content_items WHERE content_type = 'history' AND slug = ?",
      [slug]
    );

    let contentId = crypto.randomUUID();
    if (existing && existing.length > 0) {
      contentId = existing[0].id;
      await pool.query(
        `UPDATE content_items
         SET title = ?, summary = ?, status = 'published'
         WHERE id = ?`,
        [h.title, h.description, contentId]
      );
      await pool.query(
        `UPDATE history_milestones
         SET display_year = ?, display_order = ?
         WHERE content_id = ?`,
        [h.year, i + 1, contentId]
      );
    } else {
      await pool.query(
        `INSERT INTO content_items (id, content_type, slug, title, summary, status, published_at, created_by)
         VALUES (?, 'history', ?, ?, ?, 'published', CURRENT_TIMESTAMP(6), ?)`,
        [contentId, slug, h.title, h.description, effectiveAdminId]
      );
      await pool.query(
        `INSERT INTO history_milestones (content_id, display_year, display_order)
         VALUES (?, ?, ?)`,
        [contentId, h.year, i + 1]
      );
    }
  }

  // 8. Seed Community Gallery Items
  console.log("[HOPFAN Seed] Seeding community gallery items...");
  const communityPhotos = [
    { url: "/assets/community/community-01.jpeg", caption: "Schoolchildren and teacher outdoors", alt: "An adult standing outdoors with three schoolchildren" },
    { url: "/assets/community/community-02.jpeg", caption: "Group activity at the kindergarten", alt: "Schoolchildren gathered outdoors during a group activity" },
    { url: "/assets/community/community-03.jpeg", caption: "Community care and children", alt: "An adult and three schoolchildren standing outdoors" },
    { url: "/assets/community/community-04.jpeg", caption: "Mentorship and encouragement", alt: "An adult standing with three schoolchildren outdoors" },
    { url: "/assets/community/community-05.jpeg", caption: "Assembly at the community school", alt: "A large group of schoolchildren gathered outdoors" },
    { url: "/assets/community/community-06.jpeg", caption: "Joyful outdoor play and learning", alt: "Schoolchildren taking part in an outdoor group activity" },
    { url: "/assets/community/community-07.jpeg", caption: "Smiles and fellowship", alt: "An adult and three schoolchildren posing outdoors" },
    { url: "/assets/community/community-08.jpeg", caption: "Children in school uniforms", alt: "An adult standing outdoors with three schoolchildren in uniform" },
  ];

  for (let i = 0; i < communityPhotos.length; i++) {
    const photo = communityPhotos[i];
    const [existing] = await pool.query<any[]>(
      "SELECT id FROM gallery_items WHERE gallery_type = 'community' AND display_order = ?",
      [i + 1]
    );

    if (existing && existing.length > 0) {
      await pool.query(
        `UPDATE gallery_items
         SET image_url = ?, caption = ?, alt_text = ?, status = 'published'
         WHERE id = ?`,
        [photo.url, photo.caption, photo.alt, existing[0].id]
      );
    } else {
      const gid = crypto.randomUUID();
      await pool.query(
        `INSERT INTO gallery_items (id, gallery_type, image_url, caption, alt_text, display_order, status, published_at)
         VALUES (?, 'community', ?, ?, ?, ?, 'published', CURRENT_TIMESTAMP(6))`,
        [gid, photo.url, photo.caption, photo.alt, i + 1]
      );
    }
  }

  console.log("[HOPFAN Seed] Database seeding completed successfully!");
}

runSeed()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error("[HOPFAN Seed] Seeding error:", err);
    process.exit(1);
  });
