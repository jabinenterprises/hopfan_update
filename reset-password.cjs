const bcrypt = require("bcryptjs");
// import bcrypt from "bcryptjs";

async function main() {
    const newPassword = "password123";

    const passwordHash = await bcrypt.hash(newPassword, 10);

    console.log("New bcrypt hash:");
    console.log(passwordHash);
}

main().catch(console.error);