import { events, leadership, ministries, sermons, history } from "../data/church";
import { communityImages } from "../data/community";
import { historyGalleryImages } from "../data/historyGallery";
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
} from "./types";

const now = () => new Date().toISOString();
const wait = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 180));
const slugify = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

let records: ContentRecord[] = [
  ...sermons.map((item) => ({
    id: item.id,
    type: "sermons" as const,
    title: item.title,
    slug: slugify(item.title),
    summary: item.description,
    image: item.thumbnail,
    status: "published" as const,
    date: item.date,
    speaker: item.speaker,
    category: item.series,
    scripture: item.scripture,
    updatedAt: now(),
  })),
  ...ministries.map((item) => ({
    id: item.id,
    type: "ministries" as const,
    title: item.name,
    slug: slugify(item.name),
    summary: item.description,
    image: item.image,
    status: "published" as const,
    category: item.audience,
    updatedAt: now(),
  })),
  ...events.map((item) => ({
    id: item.id,
    type: "events" as const,
    title: item.title,
    slug: slugify(item.title),
    summary: item.description,
    image: item.image,
    status: "published" as const,
    date: item.date,
    category: item.category,
    location: item.location,
    updatedAt: now(),
  })),
  ...leadership.map((item) => ({
    id: item.id,
    type: "leadership" as const,
    title: item.name,
    slug: slugify(item.name),
    summary: item.bio,
    image: item.photo,
    status: "published" as const,
    category: item.title,
    updatedAt: now(),
  })),
  ...history.map((item, index) => ({
    id: `history-${index + 1}`,
    type: "history" as const,
    title: item.title,
    slug: slugify(`${item.year}-${item.title}`),
    summary: item.description,
    status: "published" as const,
    date: item.year,
    displayOrder: index + 1,
    updatedAt: now(),
  })),
  ...historyGalleryImages.map((item, index) => ({
    id: `history-image-${index + 1}`,
    type: "history" as const,
    title: `History photograph ${index + 1}`,
    slug: `history-photograph-${index + 1}`,
    summary: item.alt,
    image: item.src,
    status: "published" as const,
    displayOrder: index + 10,
    updatedAt: now(),
  })),
  ...communityImages.map((item, index) => ({
    id: `community-${index + 1}`,
    type: "community" as const,
    title: `Community impact photograph ${index + 1}`,
    slug: `community-impact-${index + 1}`,
    summary: item.alt,
    image: item.src,
    status: "published" as const,
    displayOrder: index + 1,
    updatedAt: now(),
  })),
];

let submissions: Submission[] = [];
let audit: AuditEntry[] = [
  {
    id: "audit-seed",
    actor: "Development fixture",
    action: "seed",
    entityType: "system",
    entityId: "fixtures",
    summary: "Loaded approved website content into the mock API.",
    createdAt: now(),
  },
];

const addAudit = (action: string, record: { id: string; type: string; title?: string }) => {
  audit.unshift({
    id: crypto.randomUUID(),
    actor: "Development administrator",
    action,
    entityType: record.type,
    entityId: record.id,
    summary: `${action} ${record.title ?? record.type}`,
    createdAt: now(),
  });
};

const paginate = <T,>(items: T[], options: ListOptions = {}): ApiList<T> => {
  const page = Math.max(options.page ?? 1, 1);
  const pageSize = Math.max(options.pageSize ?? 10, 1);
  const start = (page - 1) * pageSize;
  return {
    data: items.slice(start, start + pageSize),
    meta: { page, pageSize, total: items.length, totalPages: Math.max(Math.ceil(items.length / pageSize), 1) },
  };
};

export const mockApi = {
  async listContent(type: ContentType, options: ListOptions = {}) {
    const search = options.search?.toLowerCase().trim();
    const items = records
      .filter((record) => record.type === type)
      .filter((record) => !options.status || record.status === options.status)
      .filter((record) => !search || `${record.title} ${record.summary} ${record.category ?? ""}`.toLowerCase().includes(search))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return wait(paginate(items, options));
  },

  async listPublished(type: ContentType) {
    return wait(records.filter((record) => record.type === type && record.status === "published"));
  },

  async createContent(input: Omit<ContentRecord, "id" | "updatedAt">) {
    if (!input.title.trim()) throw new ApiError("A title is required.", 422, { title: "Enter a title." });
    const record: ContentRecord = { ...input, id: crypto.randomUUID(), slug: input.slug || slugify(input.title), updatedAt: now() };
    records.unshift(record);
    addAudit("created", record);
    return wait(record);
  },

  async updateContent(id: string, input: Partial<ContentRecord>) {
    const index = records.findIndex((record) => record.id === id);
    if (index < 0) throw new ApiError("Content not found.", 404);
    records[index] = { ...records[index], ...input, id, updatedAt: now() };
    addAudit("updated", records[index]);
    return wait(records[index]);
  },

  async deleteContent(id: string) {
    const record = records.find((item) => item.id === id);
    if (!record) throw new ApiError("Content not found.", 404);
    records = records.filter((item) => item.id !== id);
    addAudit("deleted", record);
    await wait(undefined);
  },

  async uploadSermonVideo(
    file: File,
    onProgress?: (percent: number) => void
  ) {
    if (onProgress) {
      onProgress(50);
      setTimeout(() => onProgress(100), 100);
    }
    return wait({
      videoUrl: `/api/v1/videos/mock-${file.name}`,
      videoFileName: file.name,
      videoSizeBytes: file.size,
      videoMimeType: file.type || "video/mp4",
      thumbnailUrl: "https://images.unsplash.com/photo-1504052434569-70ad5836ab65?w=600&h=340&fit=crop&auto=format",
      thumbnailFileName: `mock-thumb-${file.name}.jpg`,
      thumbnailStatus: "generated" as const,
    });
  },

  async generateSermonThumbnail(videoUrl: string, timestampSeconds?: number) {
    return wait({
      thumbnailUrl: "https://images.unsplash.com/photo-1504052434569-70ad5836ab65?w=600&h=340&fit=crop&auto=format",
      thumbnailFilename: `mock-frame-${timestampSeconds || 3}s.jpg`,
    });
  },

  async uploadSermonThumbnail(file: File | Blob) {
    return wait({
      thumbnailUrl: "https://images.unsplash.com/photo-1504052434569-70ad5836ab65?w=600&h=340&fit=crop&auto=format",
      thumbnailFileName: "mock-custom-thumb.jpg",
    });
  },

  async submitContact(input: ContactInput) {
    if (!input.name.trim() || !input.email.trim() || !input.message.trim()) {
      throw new ApiError("Please complete all required fields.", 422);
    }
    const record: Submission = {
      id: crypto.randomUUID(),
      type: "contact",
      name: input.name.trim(),
      email: input.email.trim(),
      phone: input.phone?.trim(),
      subject: input.subject?.trim(),
      message: input.message.trim(),
      status: "new",
      read: false,
      internalNotes: "",
      createdAt: now(),
    };
    submissions.unshift(record);
    return wait(record);
  },

  async submitPrayer(input: PrayerInput) {
    if (!input.name.trim() || !input.request.trim()) throw new ApiError("Please complete all required fields.", 422);
    const record: Submission = {
      id: crypto.randomUUID(),
      type: "prayer",
      name: input.name.trim(),
      email: input.contact?.trim(),
      message: input.request.trim(),
      confidential: input.confidential,
      status: "new",
      read: false,
      internalNotes: "",
      createdAt: now(),
    };
    submissions.unshift(record);
    return wait(record);
  },

  async listSubmissions(type: "contact" | "prayer", options: ListOptions = {}) {
    const search = options.search?.toLowerCase().trim();
    const items = submissions
      .filter((item) => item.type === type)
      .filter((item) => !options.status || item.status === options.status)
      .filter((item) => !search || `${item.name} ${item.subject ?? ""} ${item.message}`.toLowerCase().includes(search));
    return wait(paginate(items, options));
  },

  async updateSubmission(id: string, input: Partial<Submission>) {
    const index = submissions.findIndex((item) => item.id === id);
    if (index < 0) throw new ApiError("Submission not found.", 404);
    submissions[index] = { ...submissions[index], ...input, id };
    addAudit("updated", { id, type: submissions[index].type, title: `submission from ${submissions[index].name}` });
    return wait(submissions[index]);
  },

  async getMetrics(): Promise<DashboardMetrics> {
    return wait({
      totalContent: records.length,
      publishedSermons: records.filter((item) => item.type === "sermons" && item.status === "published").length,
      publishedEvents: records.filter((item) => item.type === "events" && item.status === "published").length,
      ministries: records.filter((item) => item.type === "ministries").length,
      unreadContacts: submissions.filter((item) => item.type === "contact" && !item.read).length,
      newPrayerRequests: submissions.filter((item) => item.type === "prayer" && item.status === "new").length,
    });
  },

  async listAudit() {
    return wait(audit);
  },

  async login(email: string, password: string) {
    return wait({
      token: "mock-token",
      user: { id: "mock-admin", email, displayName: "Admin User", roles: ["admin"] },
    });
  },

  async logout() {
    return wait(undefined);
  },

  async getMe() {
    return wait({
      id: "mock-admin",
      email: "admin@hopfan.org",
      displayName: "Admin User",
      roles: ["admin"],
    });
  },

  async register(input: { email: string; password: string; confirmPassword?: string; displayName: string }) {
    return wait({
      user: {
        id: crypto.randomUUID(),
        email: input.email,
        displayName: input.displayName,
        roles: ["member"],
      },
      message: "Account created successfully.",
    });
  },

  async changePassword(input: { currentPassword: string; newPassword: string; confirmPassword: string }) {
    if (input.newPassword !== input.confirmPassword) {
      throw new ApiError("New password and confirmation do not match.", 400);
    }
    return wait({ message: "Password updated successfully." });
  },

  async uploadImage(file: File, onProgress?: (percent: number) => void) {
    onProgress?.(100);
    return wait({
      url: `/api/v1/images/mock-${file.name}`,
      filename: `mock-${file.name}`,
      originalName: file.name,
      size: file.size,
      mimeType: file.type || "image/jpeg",
    });
  },
};
