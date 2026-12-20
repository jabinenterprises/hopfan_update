import crypto from "crypto";
import bcrypt from "bcryptjs";
import { pool } from "../config/db";
import { recordAudit } from "./audit";

export interface UserSessionData {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
}

export function hashSessionId(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function loginUser(
  email: string,
  plainPassword: string
): Promise<{ token: string; user: UserSessionData } | null> {
  const normalizedEmail = email.trim().toLowerCase();

  const [rows] = await pool.query<any[]>(
    `SELECT u.id, u.email, u.password_hash, u.display_name, u.is_active,
            GROUP_CONCAT(r.name) AS role_names
     FROM users u
     LEFT JOIN user_roles ur ON u.id = ur.user_id
     LEFT JOIN roles r ON ur.role_id = r.id
     WHERE LOWER(u.email) = ?
     GROUP BY u.id`,
    [normalizedEmail]
  );

  if (!rows || rows.length === 0) {
    return null;
  }

  const userRow = rows[0];

  if (!userRow.is_active) {
    return null;
  }

  const isMatch = await bcrypt.compare(plainPassword, userRow.password_hash);
  if (!isMatch) {
    return null;
  }

  const roles = userRow.role_names ? userRow.role_names.split(",") : [];

  // Update last_active_at
  await pool.query("UPDATE users SET last_active_at = CURRENT_TIMESTAMP(6) WHERE id = ?", [
    userRow.id,
  ]);

  // Create session
  const rawToken = crypto.randomBytes(32).toString("hex");
  const idHash = hashSessionId(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  await pool.query(
    `INSERT INTO sessions (id_hash, user_id, expires_at, created_at, last_seen_at)
     VALUES (?, ?, ?, CURRENT_TIMESTAMP(6), CURRENT_TIMESTAMP(6))`,
    [idHash, userRow.id, expiresAt]
  );

  const userData: UserSessionData = {
    id: userRow.id,
    email: userRow.email,
    displayName: userRow.display_name,
    roles,
  };

  await recordAudit(userRow.id, "login", "user", userRow.id, {
    email: userRow.email,
    summary: `User ${userRow.display_name} signed in successfully`,
  });

  return { token: rawToken, user: userData };
}

export async function validateSession(rawToken: string): Promise<UserSessionData | null> {
  if (!rawToken) return null;

  const idHash = hashSessionId(rawToken);

  const [rows] = await pool.query<any[]>(
    `SELECT s.id_hash, s.expires_at, u.id, u.email, u.display_name, u.is_active,
            GROUP_CONCAT(r.name) AS role_names
     FROM sessions s
     INNER JOIN users u ON s.user_id = u.id
     LEFT JOIN user_roles ur ON u.id = ur.user_id
     LEFT JOIN roles r ON ur.role_id = r.id
     WHERE s.id_hash = ? AND s.expires_at > CURRENT_TIMESTAMP(6)
     GROUP BY s.id_hash, u.id`,
    [idHash]
  );

  if (!rows || rows.length === 0) {
    return null;
  }

  const row = rows[0];
  if (!row.is_active) {
    return null;
  }

  // Touch session
  await pool.query(
    "UPDATE sessions SET last_seen_at = CURRENT_TIMESTAMP(6) WHERE id_hash = ?",
    [idHash]
  );

  const roles = row.role_names ? row.role_names.split(",") : [];

  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    roles,
  };
}

export async function destroySession(rawToken: string): Promise<void> {
  if (!rawToken) return;
  const idHash = hashSessionId(rawToken);
  await pool.query("DELETE FROM sessions WHERE id_hash = ?", [idHash]);
}

export interface RegisterUserInput {
  email: string;
  password: string;
  displayName: string;
}

export async function registerUser(
  input: RegisterUserInput
): Promise<UserSessionData> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const trimmedName = input.displayName.trim();

  // Validate format
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Please enter a valid email address.");
  }
  if (!trimmedName) {
    throw new Error("Full name is required.");
  }
  if (!input.password || input.password.length < 8) {
    throw new Error("Password must be at least 8 characters long.");
  }

  // Check duplicate email
  const [existing] = await pool.query<any[]>(
    "SELECT id FROM users WHERE LOWER(email) = ?",
    [normalizedEmail]
  );
  if (existing && existing.length > 0) {
    throw new Error("An account with this email address already exists.");
  }

  // Resolve 'member' role dynamically from the roles table
  const [roleRows] = await pool.query<any[]>(
    "SELECT id FROM roles WHERE name = 'member'"
  );
  if (!roleRows || roleRows.length === 0) {
    throw new Error(
      "The 'member' role does not exist in the database. Please initialize default roles."
    );
  }
  const memberRoleId = roleRows[0].id;

  // Hash password with bcrypt
  const passwordHash = await bcrypt.hash(input.password, 10);
  const userId = crypto.randomUUID();

  // Use transaction to ensure both user record and role assignment are saved atomically
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      `INSERT INTO users (id, email, password_hash, display_name, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, TRUE, CURRENT_TIMESTAMP(6), CURRENT_TIMESTAMP(6))`,
      [userId, normalizedEmail, passwordHash, trimmedName]
    );

    await conn.query(
      `INSERT INTO user_roles (user_id, role_id, granted_at)
       VALUES (?, ?, CURRENT_TIMESTAMP(6))`,
      [userId, memberRoleId]
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  await recordAudit(userId, "register", "user", userId, {
    email: normalizedEmail,
    displayName: trimmedName,
    summary: `New member account registered: ${trimmedName} (${normalizedEmail})`,
  });

  return {
    id: userId,
    email: normalizedEmail,
    displayName: trimmedName,
    roles: ["member"],
  };
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  confirmPassword: string
): Promise<{ message: string }> {
  if (!currentPassword) {
    throw new Error("Current password is required.");
  }
  if (!newPassword || newPassword.length < 8) {
    throw new Error("New password must be at least 8 characters long.");
  }
  if (newPassword !== confirmPassword) {
    throw new Error("New password and confirmation do not match.");
  }
  if (currentPassword === newPassword) {
    throw new Error("New password cannot be the same as your current password.");
  }

  const [rows] = await pool.query<any[]>(
    "SELECT id, password_hash, email, display_name FROM users WHERE id = ? AND is_active = TRUE",
    [userId]
  );
  if (!rows || rows.length === 0) {
    throw new Error("User account not found or is inactive.");
  }

  const user = rows[0];
  const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
  if (!isMatch) {
    throw new Error("The current password you entered is incorrect.");
  }

  const newHash = await bcrypt.hash(newPassword, 10);
  await pool.query(
    "UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP(6) WHERE id = ?",
    [newHash, userId]
  );

  await recordAudit(userId, "change_password", "user", userId, {
    email: user.email,
    summary: `User ${user.display_name} (${user.email}) changed their password successfully`,
  });

  return { message: "Password updated successfully." };
}
