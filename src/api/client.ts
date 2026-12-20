import { mockApi } from "./mock";
import {
  ApiError,
  type ApiList,
  type AuditEntry,
  type ContactInput,
  type ContentRecord,
  type ContentType,
  type DashboardMetrics,
  type ListOptions,
  type PrayerInput,
  type Submission,
  type ImageUploadResult,
} from "./types";

const apiMode = import.meta.env.VITE_API_MODE ?? "mock";
const baseUrl = (import.meta.env.VITE_API_BASE_URL ?? "/api/v1").replace(/\/$/, "");

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(payload?.error?.message ?? "The server could not complete the request.", response.status, payload?.error?.fields);
  if (payload && typeof payload === "object" && "meta" in payload) {
    return payload as unknown as T;
  }
  return payload.data ?? payload;
}

export const isMockApi = apiMode === "mock";

interface ApiClient {
  listContent(type: ContentType, options?: ListOptions): Promise<ApiList<ContentRecord>>;
  listPublished(type: ContentType): Promise<ContentRecord[]>;
  createContent(input: Omit<ContentRecord, "id" | "updatedAt">): Promise<ContentRecord>;
  updateContent(id: string, input: Partial<ContentRecord>): Promise<ContentRecord>;
  deleteContent(id: string): Promise<void>;
  submitContact(input: ContactInput): Promise<Submission>;
  submitPrayer(input: PrayerInput): Promise<Submission>;
  listSubmissions(type: "contact" | "prayer", options?: ListOptions): Promise<ApiList<Submission>>;
  updateSubmission(id: string, input: Partial<Submission>): Promise<Submission>;
  getMetrics(): Promise<DashboardMetrics>;
  listAudit(): Promise<AuditEntry[]>;
  login(email: string, password: string): Promise<{ token: string; user: { id: string; email: string; displayName: string; roles: string[] } }>;
  logout(): Promise<void>;
  getMe(): Promise<{ id: string; email: string; displayName: string; roles: string[] } | null>;
  register(input: {
    email: string;
    password: string;
    confirmPassword?: string;
    displayName: string;
  }): Promise<{ user: { id: string; email: string; displayName: string; roles: string[] }; message: string }>;
  changePassword(input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ message: string }>;
  uploadSermonVideo(
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<{
    videoUrl: string;
    videoFileName: string;
    videoSizeBytes: number;
    videoMimeType: string;
    thumbnailUrl?: string;
    thumbnailFileName?: string;
    thumbnailStatus?: "generated" | "ffmpeg_unavailable" | "failed";
    thumbnailReason?: string;
  }>;
  generateSermonThumbnail(
    videoUrl: string,
    timestampSeconds?: number
  ): Promise<{ thumbnailUrl: string; thumbnailFilename: string; timestampSeconds?: number }>;
  uploadSermonThumbnail(
    file: File | Blob
  ): Promise<{ thumbnailUrl: string; thumbnailFileName: string }>;
  uploadImage(
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<ImageUploadResult>;
}

export const api: ApiClient = isMockApi
  ? mockApi
  : {
      listContent: (type: ContentType, options: ListOptions = {}) =>
        request<ApiList<ContentRecord>>(`/admin/${type}?${new URLSearchParams(options as Record<string, string>)}`),
      listPublished: (type: ContentType) => request<ContentRecord[]>(`/${type}`),
      createContent: (input: Omit<ContentRecord, "id" | "updatedAt">) =>
        request<ContentRecord>(`/admin/${input.type}`, { method: "POST", body: JSON.stringify(input) }),
      updateContent: (id: string, input: Partial<ContentRecord>) =>
        request<ContentRecord>(`/admin/content/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
      deleteContent: (id: string) => request<void>(`/admin/content/${id}`, { method: "DELETE" }),
      submitContact: (input: ContactInput) => request<Submission>("/contact-messages", { method: "POST", body: JSON.stringify(input) }),
      submitPrayer: (input: PrayerInput) => request<Submission>("/prayer-requests", { method: "POST", body: JSON.stringify(input) }),
      listSubmissions: (type: "contact" | "prayer", options: ListOptions = {}) =>
        request<ApiList<Submission>>(`/admin/${type === "contact" ? "contact-messages" : "prayer-requests"}?${new URLSearchParams(options as Record<string, string>)}`),
      updateSubmission: (id: string, input: Partial<Submission>) =>
        request<Submission>(`/admin/submissions/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
      getMetrics: () => request<DashboardMetrics>("/admin/metrics"),
      listAudit: () => request<AuditEntry[]>("/admin/audit-logs"),
      login: (email: string, password: string) =>
        request<{ token: string; user: { id: string; email: string; displayName: string; roles: string[] } }>("/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        }),
      logout: () => request<void>("/auth/logout", { method: "POST" }),
      getMe: () => request<{ id: string; email: string; displayName: string; roles: string[] }>("/auth/me").catch(() => null),
      register: (input: { email: string; password: string; confirmPassword?: string; displayName: string }) =>
        request<{ user: { id: string; email: string; displayName: string; roles: string[] }; message: string }>("/auth/register", {
          method: "POST",
          body: JSON.stringify(input),
        }),
      changePassword: (input: { currentPassword: string; newPassword: string; confirmPassword: string }) =>
        request<{ message: string }>("/auth/change-password", {
          method: "POST",
          body: JSON.stringify(input),
        }),
      uploadSermonVideo: (file: File, onProgress?: (percent: number) => void) => {
        return new Promise<{
          videoUrl: string;
          videoFileName: string;
          videoSizeBytes: number;
          videoMimeType: string;
          thumbnailUrl?: string;
          thumbnailFileName?: string;
          thumbnailStatus?: "generated" | "ffmpeg_unavailable" | "failed";
          thumbnailReason?: string;
        }>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", `${baseUrl}/admin/sermons/upload-video`);
          xhr.withCredentials = true;

          if (onProgress && xhr.upload) {
            xhr.upload.onprogress = (e) => {
              if (e.lengthComputable) {
                const percent = Math.round((e.loaded / e.total) * 100);
                onProgress(percent);
              }
            };
          }

          xhr.onload = () => {
            if (xhr.status === 413) {
              reject(
                new ApiError(
                  "The video exceeds the server's maximum upload size limit. Please compress the video or ask your host to raise the upload limit.",
                  413
                )
              );
              return;
            }
            if (xhr.status === 502 || xhr.status === 504) {
              reject(
                new ApiError(
                  "The server timed out or dropped the connection while receiving the video. Try a smaller/compressed file.",
                  xhr.status
                )
              );
              return;
            }

            try {
              const json = JSON.parse(xhr.responseText);
              if (xhr.status >= 200 && xhr.status < 300) {
                resolve(json.data);
              } else {
                reject(
                  new ApiError(
                    json.error?.message || "Failed to upload video.",
                    xhr.status
                  )
                );
              }
            } catch {
              reject(
                new ApiError(
                  xhr.status >= 200 && xhr.status < 300
                    ? "The server returned an unexpected response after upload."
                    : `Video upload failed (HTTP ${xhr.status}).`,
                  xhr.status
                )
              );
            }
          };

          xhr.onerror = () => {
            reject(new ApiError("Network error occurred during video upload. Please check your connection and try again."));
          };

          const formData = new FormData();
          formData.append("video", file);
          xhr.send(formData);
        });
      },
      generateSermonThumbnail: (videoUrl: string, timestampSeconds?: number) =>
        request<{ thumbnailUrl: string; thumbnailFilename: string; timestampSeconds?: number }>(
          "/admin/sermons/generate-thumbnail",
          {
            method: "POST",
            body: JSON.stringify({ videoUrl, timestampSeconds }),
          }
        ),
      uploadSermonThumbnail: (file: File | Blob) => {
        return new Promise<{ thumbnailUrl: string; thumbnailFileName: string }>(
          (resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open("POST", `${baseUrl}/admin/sermons/upload-thumbnail`);
            xhr.withCredentials = true;

            xhr.onload = () => {
              if (xhr.status === 413) {
                reject(new ApiError("The thumbnail image exceeds the server's upload size limit (10 MB).", 413));
                return;
              }
              try {
                const json = JSON.parse(xhr.responseText);
                if (xhr.status >= 200 && xhr.status < 300) {
                  resolve(json.data);
                } else {
                  reject(
                    new ApiError(
                      json.error?.message || "Failed to upload thumbnail image.",
                      xhr.status
                    )
                  );
                }
              } catch {
                reject(
                  new ApiError(
                    `Thumbnail upload failed (HTTP ${xhr.status}).`,
                    xhr.status
                  )
                );
              }
            };

            xhr.onerror = () => {
              reject(new ApiError("Network error occurred during thumbnail upload."));
            };

            const formData = new FormData();
            const safeName = file instanceof File && file.name ? file.name : "thumbnail.jpg";
            formData.append("thumbnail", file, safeName);
            xhr.send(formData);
          }
        );
      },
      uploadImage: (file: File, onProgress?: (percent: number) => void) => {
        return new Promise<ImageUploadResult>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", `${baseUrl}/admin/images/upload`);
          xhr.withCredentials = true;

          if (onProgress && xhr.upload) {
            xhr.upload.onprogress = (e) => {
              if (e.lengthComputable) {
                const percent = Math.round((e.loaded / e.total) * 100);
                onProgress(percent);
              }
            };
          }

          xhr.onload = () => {
            try {
              const json = JSON.parse(xhr.responseText);
              if (xhr.status >= 200 && xhr.status < 300) {
                resolve(json.data);
              } else {
                reject(
                  new ApiError(
                    json.error?.message || "Failed to upload image.",
                    xhr.status
                  )
                );
              }
            } catch {
              reject(new ApiError("Failed to parse image upload response.", xhr.status));
            }
          };

          xhr.onerror = () => {
            reject(new ApiError("Network error occurred during image upload."));
          };

          const formData = new FormData();
          formData.append("image", file);
          xhr.send(formData);
        });
      },
    };
