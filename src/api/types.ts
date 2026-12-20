export type PublishStatus = "draft" | "published" | "archived";
export type ContentType =
  | "sermons"
  | "ministries"
  | "events"
  | "leadership"
  | "history"
  | "community";
export type SubmissionType = "contact" | "prayer";
export type SubmissionStatus = "new" | "in-review" | "responded" | "archived";

export interface ContentRecord {
  id: string;
  type: ContentType;
  title: string;
  slug: string;
  summary: string;
  image?: string;
  status: PublishStatus;
  date?: string;
  speaker?: string;
  category?: string;
  scripture?: string;
  location?: string;
  displayOrder?: number;
  videoUrl?: string;
  videoFileName?: string;
  videoSizeBytes?: number;
  videoMimeType?: string;
  updatedAt: string;
}

export interface Submission {
  id: string;
  type: SubmissionType;
  name: string;
  email?: string;
  phone?: string;
  subject?: string;
  message: string;
  confidential?: boolean;
  status: SubmissionStatus;
  read: boolean;
  internalNotes: string;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface DashboardMetrics {
  totalContent: number;
  publishedSermons: number;
  publishedEvents: number;
  ministries: number;
  unreadContacts: number;
  newPrayerRequests: number;
}

export interface ApiList<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface ListOptions {
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

export interface ContactInput {
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
}

export interface PrayerInput {
  name: string;
  contact?: string;
  request: string;
  confidential?: boolean;
}

export interface ImageUploadResult {
  url: string;
  filename: string;
  originalName: string;
  size: number;
  mimeType: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status = 500,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}
