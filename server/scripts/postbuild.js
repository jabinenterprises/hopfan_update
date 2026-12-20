import fs from "node:fs";
import path from "node:path";

const targetDir = path.resolve("dist-server");
if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

fs.writeFileSync(
  path.join(targetDir, "package.json"),
  JSON.stringify({ type: "commonjs" }, null, 2) + "\n"
);

console.log("[HOPFAN] Generated dist-server/package.json (CommonJS boundary)");
