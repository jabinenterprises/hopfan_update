import assert from "node:assert/strict";
import { resolveMediaUrl, extractOrigin } from "../src/utils/mediaUrl";

console.log("--- Starting Media URL Resolver Unit Tests ---");

const PROD_API_ORIGIN = "https://api.houseofprayerforallnations.co.ke";

// Test Case 1: /api/v1/images/example.jpeg -> Uses the configured API origin
{
  const input = "/api/v1/images/example.jpeg";
  const result = resolveMediaUrl(input, PROD_API_ORIGIN);
  const expected = "https://api.houseofprayerforallnations.co.ke/api/v1/images/example.jpeg";
  assert.equal(result, expected, `Failed Case 1: expected ${expected}, got ${result}`);
  console.log("✔ Case 1 Passed: /api/v1/images/ resolves to production API origin");
}

// Test Case 2: /api/v1/videos/example.mp4 -> Uses the configured API origin
{
  const input = "/api/v1/videos/example.mp4";
  const result = resolveMediaUrl(input, PROD_API_ORIGIN);
  const expected = "https://api.houseofprayerforallnations.co.ke/api/v1/videos/example.mp4";
  assert.equal(result, expected, `Failed Case 2: expected ${expected}, got ${result}`);
  console.log("✔ Case 2 Passed: /api/v1/videos/ resolves to production API origin");
}

// Test Case 3: /api/v1/thumbnails/example.jpeg -> Uses the configured API origin
{
  const input = "/api/v1/thumbnails/example.jpeg";
  const result = resolveMediaUrl(input, PROD_API_ORIGIN);
  const expected = "https://api.houseofprayerforallnations.co.ke/api/v1/thumbnails/example.jpeg";
  assert.equal(result, expected, `Failed Case 3: expected ${expected}, got ${result}`);
  console.log("✔ Case 3 Passed: /api/v1/thumbnails/ resolves to production API origin");
}

// Test Case 4: /images/podium.jpeg -> Preserves website asset behavior
{
  const input = "/images/podium.jpeg";
  const result = resolveMediaUrl(input, PROD_API_ORIGIN);
  const expected = "/images/podium.jpeg";
  assert.equal(result, expected, `Failed Case 4: expected ${expected}, got ${result}`);
  console.log("✔ Case 4 Passed: /images/podium.jpeg preserves website frontend asset path");
}

// Test Case 5: https://images.example.com/example.jpeg -> Preserves external URL
{
  const input = "https://images.example.com/example.jpeg";
  const result = resolveMediaUrl(input, PROD_API_ORIGIN);
  const expected = "https://images.example.com/example.jpeg";
  assert.equal(result, expected, `Failed Case 5: expected ${expected}, got ${result}`);
  console.log("✔ Case 5 Passed: External image URL preserved");
}

// Test Case 6: https://video.example.com/example.mp4 -> Preserves external URL
{
  const input = "https://video.example.com/example.mp4";
  const result = resolveMediaUrl(input, PROD_API_ORIGIN);
  const expected = "https://video.example.com/example.mp4";
  assert.equal(result, expected, `Failed Case 6: expected ${expected}, got ${result}`);
  console.log("✔ Case 6 Passed: External video URL preserved");
}

// Test Case 7: Empty or null value -> Returns empty string
{
  assert.equal(resolveMediaUrl(null, PROD_API_ORIGIN), "");
  assert.equal(resolveMediaUrl(undefined, PROD_API_ORIGIN), "");
  assert.equal(resolveMediaUrl("", PROD_API_ORIGIN), "");
  assert.equal(resolveMediaUrl("   ", PROD_API_ORIGIN), "");
  console.log("✔ Case 7 Passed: Empty, null, and undefined values safely return empty string");
}

// Test Case 8: A URL with a query string -> Preserves the query string
{
  const input = "/api/v1/images/example.jpeg?v=123&cache=bust";
  const result = resolveMediaUrl(input, PROD_API_ORIGIN);
  const expected = "https://api.houseofprayerforallnations.co.ke/api/v1/images/example.jpeg?v=123&cache=bust";
  assert.equal(result, expected, `Failed Case 8: expected ${expected}, got ${result}`);
  console.log("✔ Case 8 Passed: Query string preserved with API origin");
}

// Test Case 9: A URL with a fragment -> Preserves the fragment
{
  const input = "/api/v1/videos/example.mp4#t=30";
  const result = resolveMediaUrl(input, PROD_API_ORIGIN);
  const expected = "https://api.houseofprayerforallnations.co.ke/api/v1/videos/example.mp4#t=30";
  assert.equal(result, expected, `Failed Case 9: expected ${expected}, got ${result}`);
  console.log("✔ Case 9 Passed: URL fragment preserved with API origin");
}

// Test Case 10: A path already containing /api/v1 -> Does not duplicate the API prefix
{
  const input = "/api/v1/images/already-prefixed.jpg";
  const result = resolveMediaUrl(input, PROD_API_ORIGIN);
  assert.ok(!result.includes("/api/v1/api/v1"), "Failed Case 10: duplicated /api/v1 found!");
  assert.equal(result, "https://api.houseofprayerforallnations.co.ke/api/v1/images/already-prefixed.jpg");
  console.log("✔ Case 10 Passed: Does not duplicate /api/v1 prefix");
}

// Test Case 11: A base URL ending with / -> Does not create malformed separators
{
  const originWithTrailingSlash = "https://api.houseofprayerforallnations.co.ke/";
  const input = "/api/v1/images/clean.jpg";
  const result = resolveMediaUrl(input, originWithTrailingSlash);
  assert.equal(result, "https://api.houseofprayerforallnations.co.ke/api/v1/images/clean.jpg");
  assert.ok(!result.includes(".ke//api"), "Failed Case 11: double slash found!");
  console.log("✔ Case 11 Passed: Trailing slashes on base origin handled without double slashes");
}

// Test Case 12: Legacy routes (/thumbnails/ and /videos/) -> normalized to /api/v1/*
{
  const thumbInput = "/thumbnails/thumb-legacy-123.jpg";
  const thumbResult = resolveMediaUrl(thumbInput, PROD_API_ORIGIN);
  assert.equal(thumbResult, "https://api.houseofprayerforallnations.co.ke/api/v1/thumbnails/thumb-legacy-123.jpg");

  const videoInput = "/videos/sermon-legacy-123.mp4";
  const videoResult = resolveMediaUrl(videoInput, PROD_API_ORIGIN);
  assert.equal(videoResult, "https://api.houseofprayerforallnations.co.ke/api/v1/videos/sermon-legacy-123.mp4");
  console.log("✔ Case 12 Passed: Legacy /thumbnails/ and /videos/ normalized to /api/v1/");
}

// Test Case 13: Local development proxy mode (empty origin)
{
  const input = "/api/v1/images/local-dev.jpg";
  const result = resolveMediaUrl(input, "");
  assert.equal(result, "/api/v1/images/local-dev.jpg");
  console.log("✔ Case 13 Passed: Empty origin keeps path relative for local Vite dev proxy");
}

// Test Case 14: extractOrigin helper handles diverse URL formats
{
  assert.equal(extractOrigin("https://api.houseofprayerforallnations.co.ke/api/v1"), "https://api.houseofprayerforallnations.co.ke");
  assert.equal(extractOrigin("https://api.houseofprayerforallnations.co.ke/api/v1/"), "https://api.houseofprayerforallnations.co.ke");
  assert.equal(extractOrigin("http://localhost:5000/api/v1"), "http://localhost:5000");
  assert.equal(extractOrigin("/api/v1"), "");
  assert.equal(extractOrigin(null), "");
  console.log("✔ Case 14 Passed: extractOrigin correctly handles full URLs, ports, trailing slashes, and relative paths");
}

console.log("\n🎉 ALL 14 TEST CASES PASSED SUCCESSFULLY!");
