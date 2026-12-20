import crypto from "crypto";
import bcrypt from "bcryptjs";
import { pool } from "../config/db";

async function main() {
  const args = process.argv.slice(2);
  let email = "";
  let password = "";
  let displayName = "Admin User";

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--email" && args[i + 1]) {
      email = args[i + 1];
    } else if (args[i] === "--password" && args[i + 1]) {
      password = args[i + 1];
    } else if (args[i] === "--name" && args[i + 1]) {
      displayName = args[i + 1];
    }
  }

  if (!email || !password) {
    console.error("Usage: pnpm admin:create --email <email> --password <password> [--name <displayName>]");
    process.exit(1);
  }

  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 10);
  const userId = crypto.randomUUID();

  // Check if user exists
  const [existing] = await pool.query<any[]>(
    "SELECT id FROM users WHERE email = ?",
    [normalizedEmail]
  );

  let targetId = userId;
  if (existing && existing.length > 0) {
    targetId = existing[0].id;
    await pool.query(
      "UPDATE users SET password_hash = ?, display_name = ?, is_active = TRUE WHERE id = ?",
      [passwordHash, displayName, targetId]
    );
    console.log(`Updated existing user ${normalizedEmail} to administrator.`);
  } else {
    await pool.query(
      `INSERT INTO users (id, email, password_hash, display_name, is_active)
       VALUES (?, ?, ?, ?, TRUE)`,
      [targetId, normalizedEmail, passwordHash, displayName]
    );
    console.log(`Created new user ${normalizedEmail}.`);
  }

  // Ensure admin role is granted
  await pool.query(
    `INSERT INTO user_roles (user_id, role_id)
     VALUES (?, 1)
     ON DUPLICATE KEY UPDATE role_id = 1`,
    [targetId]
  );

  console.log(`Administrator rights granted to: ${normalizedEmail}`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Failed to provision administrator:", err);
  process.exit(1);
});
