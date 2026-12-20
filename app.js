// HOPFAN — cPanel Node.js Application Entry Point
// ─────────────────────────────────────────────────────────────────────
// cPanel's Node.js App Manager (Passenger) executes this file to start
// the application.
//
// Because the root package.json defines "type": "module", this entry
// point uses ES module syntax to load dotenv and the compiled server.
// The dist-server directory contains its own package.json ("type": "commonjs")
// allowing the compiled CommonJS server bundle to run seamlessly.
// ─────────────────────────────────────────────────────────────────────

import "dotenv/config";
import "./dist-server/server/index.js";
