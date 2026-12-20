/**
 * HOPFAN URL and Path Validator (Server-side)
 *
 * Validates media and image references, supporting:
 * 1. Absolute HTTP/HTTPS URLs (e.g. https://example.com/image.jpg)
 * 2. Safe root-relative application paths (e.g. /api/v1/thumbnails/sermon-thumb-....jpg or /images/podium.jpeg)
 * 3. Optional empty values
 *
 * Explicitly rejects:
 * - Dangerous schemes (javascript:, file:, data:, vbscript:, etc.)
 * - Protocol-relative URLs (//example.com/...)
 * - Directory traversal attempts (.. segments)
 * - Malformed strings
 */

export interface UrlValidationResult {
  isValid: boolean;
  error?: string;
  isRelative?: boolean;
  normalized?: string;
}

export function validateImageUrl(
  value: string | null | undefined,
  isRequired: boolean = false
): UrlValidationResult {
  if (value === undefined || value === null || String(value).trim() === "") {
    if (isRequired) {
      return { isValid: false, error: "An image URL or path is required." };
    }
    return { isValid: true, normalized: "" };
  }

  const trimmed = String(value).trim();

  // Reject dangerous schemes
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("file:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:")
  ) {
    return {
      isValid: false,
      error: "Unsupported or unsafe URL protocol.",
    };
  }

  // Reject protocol-relative URLs
  if (trimmed.startsWith("//")) {
    return {
      isValid: false,
      error: "Protocol-relative URLs are not permitted.",
    };
  }

  // Check for root-relative application paths
  if (trimmed.startsWith("/")) {
    // Prevent directory traversal and invalid characters
    if (
      trimmed.includes("..") ||
      trimmed.includes("\\") ||
      trimmed.includes("\0") ||
      /[\r\n]/.test(trimmed)
    ) {
      return {
        isValid: false,
        error: "Path traversal or invalid characters detected in image path.",
      };
    }

    // Must be a safe relative path starting with /
    // Allowed characters: letters, digits, underscores, dashes, dots, slashes, and safe query strings
    const relativePathRegex = /^\/[a-zA-Z0-9_\-\.\/]+(\?[a-zA-Z0-9_\-\.=&%]*)?$/;
    if (!relativePathRegex.test(trimmed)) {
      return {
        isValid: false,
        error:
          "Please enter a valid root-relative application path (e.g. /api/v1/thumbnails/... or /images/...).",
      };
    }

    return { isValid: true, isRelative: true, normalized: trimmed };
  }

  // Check for absolute HTTP or HTTPS URLs
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        isValid: false,
        error: "Only http:// and https:// URLs are supported.",
      };
    }

    if (!parsed.hostname || parsed.hostname.trim() === "") {
      return {
        isValid: false,
        error: "Please enter a valid URL with a hostname.",
      };
    }

    return { isValid: true, isRelative: false, normalized: trimmed };
  } catch {
    return {
      isValid: false,
      error:
        "Please enter a valid absolute URL (e.g. https://example.com/image.jpg) or root-relative path (e.g. /api/v1/thumbnails/...).",
    };
  }
}
