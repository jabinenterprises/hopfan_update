/**
 * Centralized Media URL Resolver for HOPFAN.
 *
 * Resolves uploaded backend media (images, videos, thumbnails) to the authoritative
 * API host in production, while preserving website static assets, external URLs,
 * and relative paths in local development proxy mode.
 */

/**
 * Extracts the origin (protocol + host + port) from a configured API or media base URL.
 * If the URL is relative (e.g. "/api/v1"), returns an empty string.
 */
export function extractOrigin(url?: string | null): string {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim().replace(/\/+$/, "");
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      return new URL(trimmed).origin;
    } catch {
      return "";
    }
  }
  return "";
}

/**
 * Returns the configured API origin based on Vite environment variables.
 * Prioritizes VITE_MEDIA_BASE_URL if explicitly defined, otherwise falls back to VITE_API_BASE_URL.
 */
export function getApiOrigin(): string {
  const mediaBase = import.meta.env.VITE_MEDIA_BASE_URL as string | undefined;
  if (mediaBase && mediaBase.trim()) {
    const origin = extractOrigin(mediaBase);
    if (origin) return origin;
  }

  const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "/api/v1";
  return extractOrigin(apiBase);
}

/**
 * Returns the clean, configured API base URL (e.g. "https://api.houseofprayerforallnations.co.ke/api/v1" or "/api/v1").
 */
export function getApiBaseUrl(): string {
  const base = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "/api/v1";
  return base.trim().replace(/\/+$/, "");
}

/**
 * Resolves a media path or URL for safe display in <img>, <video>, <source>, and style attributes.
 *
 * Behavior:
 * - Empty / null / undefined -> returns ""
 * - Absolute HTTP / HTTPS / protocol-relative URLs -> preserved unchanged
 * - Blob / Data URLs -> preserved unchanged
 * - API-hosted media paths (/api/v1/images/*, /api/v1/videos/*, /api/v1/thumbnails/*) ->
 *     Resolved against the configured API origin in production (e.g. https://api.houseofprayerforallnations.co.ke/api/v1/...)
 *     or kept relative in local development proxy mode.
 * - Legacy paths (/thumbnails/*, /videos/*) -> normalized to /api/v1/* and resolved.
 * - Website static assets (/images/*, /assets/*) -> preserved as frontend website origin assets.
 *
 * @param path The raw media URL or path
 * @param customOrigin Optional override origin for deterministic unit testing
 */
export function resolveMediaUrl(path?: string | null, customOrigin?: string): string {
  if (!path || typeof path !== "string") return "";
  const trimmed = path.trim();
  if (!trimmed) return "";

  // 1. Preserve absolute external, protocol-relative, data, or blob URLs
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }

  const origin = customOrigin !== undefined ? customOrigin.trim().replace(/\/+$/, "") : getApiOrigin();

  // 2. Identify API-hosted media routes
  const isApiMedia =
    trimmed.startsWith("/api/v1/images/") ||
    trimmed.startsWith("/api/v1/videos/") ||
    trimmed.startsWith("/api/v1/thumbnails/") ||
    trimmed.startsWith("api/v1/images/") ||
    trimmed.startsWith("api/v1/videos/") ||
    trimmed.startsWith("api/v1/thumbnails/") ||
    trimmed.startsWith("/thumbnails/") ||
    trimmed.startsWith("thumbnails/") ||
    trimmed.startsWith("/videos/") ||
    trimmed.startsWith("videos/");

  if (isApiMedia) {
    let normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;

    // Normalize legacy paths missing /api/v1
    if (normalized.startsWith("/thumbnails/")) {
      normalized = `/api/v1${normalized}`;
    } else if (normalized.startsWith("/videos/")) {
      normalized = `/api/v1${normalized}`;
    }

    if (origin) {
      return `${origin}${normalized}`;
    }
    return normalized;
  }

  // 3. Website-owned static assets (e.g. /images/podium.jpeg, /assets/...) or other relative paths
  return trimmed;
}
