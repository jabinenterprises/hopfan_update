import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router";
import { api } from "../api/client";
import { ApiError, type ContentRecord, type ContentType, type PublishStatus } from "../api/types";
import Button from "../components/ui/Button";
import {
  FormGroup,
  FormLabel,
  TextInput,
  Textarea,
  SelectInput,
  FormHelperText,
  FormErrorMessage,
} from "../components/ui/FormControls";
import ImageUploadField from "../components/ui/ImageUploadField";
import DatePicker from "../components/ui/DatePicker";
import SpeakerCombobox from "../components/ui/SpeakerCombobox";
import { validateImageUrl } from "../utils/urlValidator";
import { formatToDDMMYYYY, isValidDDMMYYYY } from "../utils/dateFormatter";
import { resolveMediaUrl } from "../utils/mediaUrl";
import { extractVideoThumbnailBlob, isUploadedLocalVideoUrl } from "../utils/videoThumbnail";

const getImageFieldConfig = (contentType: ContentType) => {
  switch (contentType) {
    case "leadership":
      return {
        label: "Leader portrait photograph",
        helperText: "Upload a portrait photograph of this church leader from your device. Displayed on leadership profiles.",
        aspectRatio: "portrait" as const,
      };
    case "events":
      return {
        label: "Event poster or cover image",
        helperText: "Upload an event poster, banner, or promotional photograph from your device.",
        aspectRatio: "landscape" as const,
      };
    case "ministries":
      return {
        label: "Ministry presentation image",
        helperText: "Upload a ministry photograph or banner from your device. Displayed on public ministry cards and details.",
        aspectRatio: "auto" as const,
      };
    case "history":
      return {
        label: "Church history photograph",
        helperText: "Upload a verified archive or milestone photograph from your device. Displayed in the historical gallery and lightbox.",
        aspectRatio: "auto" as const,
      };
    case "community":
      return {
        label: "Community impact photograph",
        helperText: "Upload an approved outreach, school, or community photograph from your device. Displayed in the impact gallery.",
        aspectRatio: "auto" as const,
      };
    default:
      return {
        label: "Cover image or photo",
        helperText: "Upload an image from your device or specify a reference URL.",
        aspectRatio: "auto" as const,
      };
  }
};

const labels: Record<ContentType, { singular: string; plural: string; description: string }> = {
  sermons: { singular: "sermon", plural: "Sermons", description: "Messages, media references, speakers, Scripture, and publication." },
  ministries: { singular: "ministry", plural: "Ministries", description: "Ministry descriptions, visibility, imagery, and public presentation." },
  events: { singular: "event", plural: "Events & services", description: "Upcoming gatherings, locations, dates, and publication." },
  leadership: { singular: "leader", plural: "Leadership", description: "Approved profiles, titles, biographies, and display order." },
  history: { singular: "history entry", plural: "Church history", description: "Verified milestones and the existing historical gallery." },
  community: { singular: "gallery entry", plural: "School & community impact", description: "Safeguarded gallery images, captions, alt text, and order." },
};

const allowedTypes = Object.keys(labels) as ContentType[];
const blank = (type: ContentType): Omit<ContentRecord, "id" | "updatedAt"> => ({
  type,
  title: "",
  slug: "",
  summary: "",
  image: "",
  status: "draft",
  date: "",
  speaker: "",
  category: "",
  scripture: "",
  location: "",
  videoUrl: "",
  videoFileName: "",
  videoSizeBytes: undefined,
  videoMimeType: "",
});

function formatBytes(bytes?: number) {
  if (!bytes || bytes <= 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

export default function ContentManager() {
  const routeType = useParams().type as ContentType;
  const type = allowedTypes.includes(routeType) ? routeType : "sermons";
  const copy = labels[type];
  const [items, setItems] = useState<ContentRecord[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<Partial<ContentRecord> | null>(null);
  const [saving, setSaving] = useState(false);

  // Video state management
  const [videoSourceType, setVideoSourceType] = useState<"upload" | "external" | "none">("upload");
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPhase, setUploadPhase] = useState<"idle" | "uploading" | "uploaded" | "error">("idle");
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const lastUploadedFileRef = useRef<File | null>(null);
  const uploadOpRef = useRef(0);

  // Thumbnail state management
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const [thumbnailLoading, setThumbnailLoading] = useState(false);
  const [thumbnailPhase, setThumbnailPhase] = useState<"idle" | "generating" | "generated" | "error">("idle");
  const [thumbnailError, setThumbnailError] = useState("");
  const [thumbnailSuccess, setThumbnailSuccess] = useState("");
  const [generatedThumbnail, setGeneratedThumbnail] = useState("");
  const [customThumbnailUrl, setCustomThumbnailUrl] = useState("");
  const [customUrlError, setCustomUrlError] = useState("");
  const [dateError, setDateError] = useState("");
  const originalDateRef = useRef("");

  // Leadership speaker options (for Sermons form editable dropdown)
  const [leadershipNames, setLeadershipNames] = useState<string[]>([]);
  const [leadershipLoading, setLeadershipLoading] = useState(false);
  const [leadershipError, setLeadershipError] = useState("");

  const loadLeadershipNames = useCallback(async () => {
    setLeadershipLoading(true);
    setLeadershipError("");
    try {
      const result = await api.listContent("leadership", { pageSize: 100 });
      const seen = new Set<string>();
      const names: string[] = [];
      for (const leader of result.data ?? []) {
        const name = (leader.title ?? "").trim();
        if (!name) continue;
        const key = name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          names.push(name);
        }
      }
      names.sort((a, b) => a.localeCompare(b));
      setLeadershipNames(names);
    } catch (reason) {
      setLeadershipNames([]);
      setLeadershipError(
        reason instanceof Error && reason.message
          ? `Could not load leadership names: ${reason.message}`
          : "Could not load leadership names."
      );
    } finally {
      setLeadershipLoading(false);
    }
  }, []);

  useEffect(() => {
    if (type === "sermons") {
      loadLeadershipNames();
    }
  }, [type, loadLeadershipNames]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await api.listContent(type, { search, status, pageSize: 100 });
      setItems(result.data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Content could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [search, status, type]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setEditor(null); setSearch(""); setStatus(""); }, [type]);

  const openEditor = (record: Partial<ContentRecord>) => {
    uploadOpRef.current += 1;
    lastUploadedFileRef.current = null;
    const formattedDate = record.date ? formatToDDMMYYYY(record.date) : "";
    originalDateRef.current = formattedDate;
    setEditor({ ...record, date: formattedDate });
    setDateError("");
    setUploadError("");
    setUploadSuccess("");
    setUploadProgress(null);
    setUploading(false);
    setUploadPhase("idle");
    setThumbnailLoading(false);
    setThumbnailPhase("idle");
    setThumbnailError("");
    setThumbnailSuccess("");
    setCustomUrlError("");

    if (record.image) {
      if (
        record.image.startsWith("/api/v1/thumbnails/") ||
        record.image.startsWith("/thumbnails/")
      ) {
        setGeneratedThumbnail(record.image);
        setCustomThumbnailUrl("");
      } else {
        setGeneratedThumbnail("");
        setCustomThumbnailUrl(record.image);
      }
    } else {
      setGeneratedThumbnail("");
      setCustomThumbnailUrl("");
    }

    if (type === "sermons") {
      loadLeadershipNames();
      if (record.videoUrl) {
        if (record.videoFileName || isUploadedLocalVideoUrl(record.videoUrl)) {
          setVideoSourceType("upload");
        } else {
          setVideoSourceType("external");
        }
      } else {
        setVideoSourceType("upload");
      }
    }
  };

  const applyNewThumbnail = (thumbnailUrl: string, message: string) => {
    setGeneratedThumbnail(thumbnailUrl);
    setCustomThumbnailUrl("");
    setCustomUrlError("");
    setEditor((prev) => (prev ? { ...prev, image: thumbnailUrl } : null));
    setThumbnailPhase("generated");
    setThumbnailError("");
    setThumbnailSuccess(message);
  };

  const runBrowserFrameExtraction = async (
    source: File | string,
    opId: number,
    options?: { timestampSeconds?: number; successMessage?: string }
  ): Promise<boolean> => {
    const extracted = await extractVideoThumbnailBlob(source, {
      timestampSeconds: options?.timestampSeconds,
    });
    if (uploadOpRef.current !== opId) return false;

    const uploaded = await api.uploadSermonThumbnail(extracted.blob);
    if (uploadOpRef.current !== opId) return false;

    if (!uploaded?.thumbnailUrl) {
      throw new Error("The server did not return a valid thumbnail URL.");
    }

    const msg =
      options?.successMessage ??
      `Thumbnail generated automatically from video (frame at ${Math.round(extracted.timestampSeconds)}s).`;
    applyNewThumbnail(uploaded.thumbnailUrl, msg);
    return true;
  };

  const handleVideoFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (uploading || thumbnailPhase === "generating") return;

    const MAX_SIZE = 200 * 1024 * 1024; // 200 MB
    if (file.size <= 0) {
      setUploadPhase("error");
      setUploadError("The selected video file is empty. Please choose a valid video.");
      return;
    }
    if (file.size > MAX_SIZE) {
      setUploadPhase("error");
      setUploadError(`Selected file exceeds the 200 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB). Please select a smaller file.`);
      return;
    }

    const validExtensions = [".mp4", ".webm", ".mov"];
    const dotIndex = file.name.lastIndexOf(".");
    const extension = dotIndex >= 0 ? file.name.substring(dotIndex).toLowerCase() : "";
    if (!validExtensions.includes(extension)) {
      setUploadPhase("error");
      setUploadError(`Unsupported video format "${extension || "unknown"}". Supported formats: MP4, WebM, MOV.`);
      return;
    }

    const opId = ++uploadOpRef.current;
    lastUploadedFileRef.current = file;

    setUploading(true);
    setUploadPhase("uploading");
    setUploadError("");
    setUploadSuccess("");
    setUploadProgress(0);
    setThumbnailError("");
    setThumbnailSuccess("");
    setThumbnailPhase("idle");

    let hadExistingThumbnail = Boolean(activeThumbnail);

    try {
      const response = await api.uploadSermonVideo(file, (percent) => {
        if (uploadOpRef.current === opId) {
          setUploadProgress(percent);
        }
      });

      if (uploadOpRef.current !== opId) return;

      setUploading(false);
      setUploadProgress(100);
      setUploadPhase("uploaded");

      // Attach the uploaded video immediately while preserving any existing thumbnail until a new one succeeds
      setEditor((prev) =>
        prev
          ? {
            ...prev,
            videoUrl: response.videoUrl,
            videoFileName: response.videoFileName,
            videoSizeBytes: response.videoSizeBytes,
            videoMimeType: response.videoMimeType,
            ...(response.thumbnailUrl ? { image: response.thumbnailUrl } : {}),
          }
          : null
      );

      if (response.thumbnailUrl) {
        applyNewThumbnail(
          response.thumbnailUrl,
          "Thumbnail generated automatically from the uploaded video."
        );
        setUploadSuccess(
          `Uploaded "${response.videoFileName}" (${formatBytes(response.videoSizeBytes)}) successfully.`
        );
        return;
      }

      // Server could not generate a thumbnail (e.g. FFmpeg unavailable on cPanel shared hosting).
      // Automatically extract a representative frame directly from the local File and upload it.
      setUploadSuccess(
        `Uploaded "${response.videoFileName}" (${formatBytes(response.videoSizeBytes)}) successfully.`
      );
      setThumbnailLoading(true);
      setThumbnailPhase("generating");
      setThumbnailError("");
      setThumbnailSuccess("");

      try {
        await runBrowserFrameExtraction(file, opId, {
          successMessage: "Thumbnail generated automatically from the uploaded video.",
        });
      } catch (fallbackErr: any) {
        if (uploadOpRef.current !== opId) return;
        setThumbnailPhase("error");
        const detail = fallbackErr?.message || "Could not decode a video frame.";
        setThumbnailError(
          `Automatic thumbnail generation failed (${detail}).` +
          (hadExistingThumbnail
            ? " Your previous thumbnail has been preserved."
            : "") +
          " You can retry or upload a custom thumbnail image."
        );
      } finally {
        if (uploadOpRef.current === opId) {
          setThumbnailLoading(false);
        }
      }
    } catch (err) {
      if (uploadOpRef.current !== opId) return;
      lastUploadedFileRef.current = null;
      setUploading(false);
      setUploadProgress(null);
      setUploadPhase("error");
      setUploadError(err instanceof Error ? err.message : "Video upload failed. Please try again.");
    }
  };

  const handleRegenerateThumbnail = async () => {
    if (!editor?.videoUrl || !isUploadedLocalVideoUrl(editor.videoUrl)) return;
    if (uploading || thumbnailLoading) return;

    const opId = ++uploadOpRef.current;
    const hadExistingThumbnail = Boolean(activeThumbnail);

    setThumbnailLoading(true);
    setThumbnailPhase("generating");
    setThumbnailError("");
    setThumbnailSuccess("");

    try {
      const res = await api.generateSermonThumbnail(editor.videoUrl);
      if (uploadOpRef.current !== opId) return;
      applyNewThumbnail(res.thumbnailUrl, "Generated representative thumbnail from video.");
    } catch (serverErr: any) {
      if (uploadOpRef.current !== opId) return;
      // Fallback to browser extraction using local File (if uploaded in this session) or public video URL
      const fallbackSource = lastUploadedFileRef.current ?? resolveMediaUrl(editor.videoUrl);
      try {
        await runBrowserFrameExtraction(fallbackSource, opId, {
          successMessage: "Generated representative thumbnail from video.",
        });
      } catch (browserErr: any) {
        if (uploadOpRef.current !== opId) return;
        setThumbnailPhase("error");
        const reason = browserErr?.message || serverErr?.message || "Failed to generate thumbnail.";
        setThumbnailError(
          `Failed to generate thumbnail (${reason}).` +
          (hadExistingThumbnail ? " Your existing thumbnail has been preserved." : "") +
          " You can retry or upload a custom image."
        );
      }
    } finally {
      if (uploadOpRef.current === opId) {
        setThumbnailLoading(false);
      }
    }
  };

  const handleCaptureCurrentFrame = async () => {
    const vid = previewVideoRef.current;
    if (!vid || !editor?.videoUrl || !isUploadedLocalVideoUrl(editor.videoUrl)) return;
    if (uploading || thumbnailLoading) return;

    const captureTime = Number.isFinite(vid.currentTime) ? vid.currentTime : 0;
    const opId = ++uploadOpRef.current;
    const hadExistingThumbnail = Boolean(activeThumbnail);

    setThumbnailLoading(true);
    setThumbnailPhase("generating");
    setThumbnailError("");
    setThumbnailSuccess("");

    try {
      const res = await api.generateSermonThumbnail(editor.videoUrl, captureTime);
      if (uploadOpRef.current !== opId) return;
      applyNewThumbnail(res.thumbnailUrl, `Captured video frame at ${Math.round(captureTime)}s.`);
    } catch (serverErr: any) {
      if (uploadOpRef.current !== opId) return;
      const fallbackSource = lastUploadedFileRef.current ?? resolveMediaUrl(editor.videoUrl);
      try {
        await runBrowserFrameExtraction(fallbackSource, opId, {
          timestampSeconds: captureTime,
          successMessage: `Captured video frame at ${Math.round(captureTime)}s.`,
        });
      } catch (browserErr: any) {
        if (uploadOpRef.current !== opId) return;
        setThumbnailPhase("error");
        const reason = browserErr?.message || serverErr?.message || "Could not extract video frame.";
        setThumbnailError(
          `Could not capture frame (${reason}).` +
          (hadExistingThumbnail ? " Your existing thumbnail has been preserved." : "") +
          " Try uploading a custom thumbnail image instead."
        );
      }
    } finally {
      if (uploadOpRef.current === opId) {
        setThumbnailLoading(false);
      }
    }
  };

  const handleCustomThumbnailUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (file.size <= 0) {
      setThumbnailPhase("error");
      setThumbnailError("Selected image file is empty.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setThumbnailPhase("error");
      setThumbnailError(`Selected image exceeds 10 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`);
      return;
    }

    const opId = ++uploadOpRef.current;
    setThumbnailLoading(true);
    setThumbnailPhase("generating");
    setThumbnailError("");
    setThumbnailSuccess("");

    try {
      const res = await api.uploadSermonThumbnail(file);
      if (uploadOpRef.current !== opId) return;
      applyNewThumbnail(res.thumbnailUrl, "Uploaded custom thumbnail successfully.");
    } catch (err: any) {
      if (uploadOpRef.current !== opId) return;
      setThumbnailPhase("error");
      setThumbnailError(err?.message || "Failed to upload custom thumbnail.");
    } finally {
      if (uploadOpRef.current === opId) {
        setThumbnailLoading(false);
      }
    }
  };

  const handleRemoveThumbnail = () => {
    uploadOpRef.current += 1;
    setGeneratedThumbnail("");
    setCustomThumbnailUrl("");
    setCustomUrlError("");
    setEditor((prev) => (prev ? { ...prev, image: "" } : null));
    setThumbnailPhase("idle");
    setThumbnailSuccess("");
    setThumbnailError("");
  };

  const handleCustomUrlChange = (value: string) => {
    setCustomThumbnailUrl(value);
    const trimmed = value.trim();
    if (trimmed === "") {
      setCustomUrlError("");
      setEditor((prev) => (prev ? { ...prev, image: generatedThumbnail || "" } : null));
    } else {
      const check = validateImageUrl(trimmed, false);
      if (!check.isValid) {
        setCustomUrlError(check.error || "Please enter a valid URL or path.");
      } else {
        setCustomUrlError("");
      }
      setEditor((prev) => (prev ? { ...prev, image: trimmed } : null));
    }
  };

  const handleRemoveVideo = () => {
    uploadOpRef.current += 1;
    lastUploadedFileRef.current = null;
    setEditor((prev) => prev ? {
      ...prev,
      videoUrl: "",
      videoFileName: "",
      videoSizeBytes: undefined,
      videoMimeType: "",
    } : null);
    setUploadPhase("idle");
    setUploadSuccess("");
    setUploadError("");
    setUploadProgress(null);
    setThumbnailLoading(false);
    setThumbnailPhase("idle");
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editor) return;

    // Validate thumbnail / image URL
    let effectiveThumbnail = "";
    if (type === "sermons") {
      if (customThumbnailUrl.trim()) {
        const check = validateImageUrl(customThumbnailUrl.trim(), false);
        if (!check.isValid) {
          setCustomUrlError(check.error || "Please enter a valid image URL or path.");
          setError("Please fix the thumbnail URL error before saving.");
          return;
        }
        effectiveThumbnail = customThumbnailUrl.trim();
      } else if (generatedThumbnail) {
        effectiveThumbnail = generatedThumbnail;
      } else if (editor.image) {
        effectiveThumbnail = editor.image;
      }
    } else {
      if (editor.image && editor.image.trim()) {
        const check = validateImageUrl(editor.image.trim(), false);
        if (!check.isValid) {
          setCustomUrlError(check.error || "Please enter a valid image URL or path.");
          setError("Please fix the image URL error before saving.");
          return;
        }
        effectiveThumbnail = editor.image.trim();
      }
    }

    setSaving(true);
    setError("");
    setDateError("");
    try {
      let normalizedDate = "";
      if (type !== "leadership" && editor.date && editor.date.trim()) {
        const trimmed = editor.date.trim();
        const isYYYY = /^\d{4}$/.test(trimmed);
        const isDDMMYYYY = /^\d{2}-\d{2}-\d{4}$/.test(trimmed);
        const isISO = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
        const isSlash = /^\d{2}\/\d{2}\/\d{4}$/.test(trimmed);

        if (type === "sermons") {
          const unchangedLegacyYear = Boolean(editor.id && isYYYY && trimmed === originalDateRef.current);
          if (unchangedLegacyYear) {
            normalizedDate = trimmed;
          } else if (isDDMMYYYY || isISO || isSlash) {
            const candidate = formatToDDMMYYYY(trimmed);
            if (!isValidDDMMYYYY(candidate)) {
              const msg = "Please select or enter a valid calendar date in DD-MM-YYYY format (e.g. 20-09-2026).";
              setDateError(msg);
              setError(msg);
              setSaving(false);
              return;
            }
            normalizedDate = candidate;
          } else {
            const msg = "Please enter the sermon date in DD-MM-YYYY format (e.g. 20-09-2026).";
            setDateError(msg);
            setError(msg);
            setSaving(false);
            return;
          }
        } else {
          normalizedDate = formatToDDMMYYYY(trimmed);
        }
      }

      // Clean up video fields based on chosen source type
      const payload: Partial<ContentRecord> = {
        ...editor,
        ...(type === "leadership"
          ? { date: undefined }
          : { date: type === "sermons" ? normalizedDate : (normalizedDate || undefined) }),
        image: effectiveThumbnail,
      };
      if (type === "leadership") {
        delete payload.date;
      }
      if (type === "sermons") {
        payload.speaker = (editor.speaker ?? "").trim();
        if (videoSourceType === "none") {
          payload.videoUrl = "";
          payload.videoFileName = "";
          payload.videoSizeBytes = undefined;
          payload.videoMimeType = "";
        } else if (videoSourceType === "external") {
          payload.videoFileName = "";
          payload.videoSizeBytes = undefined;
          payload.videoMimeType = "";
        }
      }

      if (editor.id) {
        await api.updateContent(editor.id, payload);
      } else {
        await api.createContent({ ...blank(type), ...payload, type } as Omit<ContentRecord, "id" | "updatedAt">);
      }
      setEditor(null);
      await load();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The record could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item: ContentRecord) => {
    if (!window.confirm(`Delete “${item.title}”? This development action cannot be undone.`)) return;
    try {
      await api.deleteContent(item.id);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The record could not be deleted.");
    }
  };

  const closeEditor = () => {
    uploadOpRef.current += 1;
    lastUploadedFileRef.current = null;
    setEditor(null);
  };

  const activeThumbnail = type === "sermons"
    ? (customThumbnailUrl.trim() || generatedThumbnail || editor?.image || "")
    : (editor?.image || "");
  const isLocalUploadedVideo = isUploadedLocalVideoUrl(editor?.videoUrl);

  return (
    <main>
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8">
        <div>
          <p className="admin-eyebrow">Content management</p>
          <h1 className="admin-title">{copy.plural}</h1>
          <p className="admin-subtitle">{copy.description}</p>
        </div>
        <Button onClick={() => openEditor(blank(type))}>Add {copy.singular}</Button>
      </div>

      {error && <div className="admin-error mb-6" role="alert">{error}</div>}

      <section className="admin-panel">
        <div className="grid sm:grid-cols-[1fr_12rem] gap-3 mb-6">
          <div>
            <label className="sr-only" htmlFor="content-search">Search {copy.plural}</label>
            <input id="content-search" className="admin-field" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${copy.plural.toLowerCase()}…`} />
          </div>
          <div>
            <label className="sr-only" htmlFor="status-filter">Filter by status</label>
            <select id="status-filter" className="admin-field" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        {loading ? <p className="admin-empty">Loading content…</p> : items.length === 0 ? (
          <div className="admin-empty"><p className="font-medium text-church-dark mb-1">No records found</p><p>Adjust the filters or add a {copy.singular}.</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[680px]">
              <thead>
                <tr className="text-xs uppercase tracking-wider text-church-medium-gray border-b border-gray-200">
                  <th className="pb-3 font-medium">{type === "leadership" ? "Name" : "Title"}</th>
                  {type === "sermons" && <th className="pb-3 font-medium">Video</th>}
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium">Updated</th>
                  <th className="pb-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-4 pr-6">
                      <p className="font-medium">{item.title}</p>
                      <p className="text-xs text-church-medium-gray mt-1 line-clamp-1">{item.date ? `${item.date} · ` : ""}{item.category ?? item.summary}</p>
                    </td>
                    {type === "sermons" && (
                      <td className="py-4">
                        {item.videoUrl ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                              <path d="M3 2l7 4-7 4V2z" />
                            </svg>
                            {item.videoFileName ? "Uploaded" : "External URL"}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">None</span>
                        )}
                      </td>
                    )}
                    <td className="py-4"><span className={`admin-status admin-status--${item.status}`}>{item.status}</span></td>
                    <td className="py-4 text-sm text-church-medium-gray">{new Date(item.updatedAt).toLocaleDateString()}</td>
                    <td className="py-4 text-right whitespace-nowrap">
                      <button className="admin-table-action" onClick={() => openEditor(item)}>Edit</button>
                      <button className="admin-table-action text-red-700" onClick={() => remove(item)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editor && (
        <div className="fixed inset-0 z-50 bg-black/60 p-4 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="editor-title">
          <div className="max-w-2xl mx-auto my-8 bg-white rounded-2xl shadow-xl">
            <div className="p-6 border-b border-gray-200 flex items-center justify-between">
              <div>
                <p className="admin-eyebrow">Editor</p>
                <h2 id="editor-title" className="font-serif text-2xl font-semibold">{editor.id ? "Edit" : "Add"} {copy.singular}</h2>
              </div>
              <button
                type="button"
                className="text-sm text-church-medium-gray hover:text-church-dark p-1 rounded transition-colors"
                onClick={closeEditor}
              >
                ✕ Close
              </button>
            </div>
            <form onSubmit={save} className="p-6 space-y-5" noValidate>
              <FormGroup>
                <FormLabel htmlFor="record-title" required>
                  {type === "leadership" ? "Name" : "Title"}
                </FormLabel>
                <TextInput
                  id="record-title"
                  required
                  value={editor.title ?? ""}
                  onChange={(event) => setEditor({ ...editor, title: event.target.value })}
                  placeholder={type === "leadership" ? "Enter full name" : `Enter ${copy.singular} title`}
                />
              </FormGroup>

              <FormGroup>
                <FormLabel htmlFor="record-summary" required>
                  {type === "community" ? "Alt text / caption" : "Description"}
                </FormLabel>
                <Textarea
                  id="record-summary"
                  required
                  rows={4}
                  value={editor.summary ?? ""}
                  onChange={(event) => setEditor({ ...editor, summary: event.target.value })}
                  placeholder={`Enter ${copy.singular} description`}
                />
              </FormGroup>

              {type === "leadership" ? (
                <div className="grid sm:grid-cols-2 gap-5">
                  <FormGroup>
                    <FormLabel htmlFor="record-category">Title</FormLabel>
                    <TextInput
                      id="record-category"
                      value={editor.category ?? ""}
                      onChange={(event) => setEditor({ ...editor, category: event.target.value })}
                      placeholder="e.g. Pastor, Evangelist, Bishop, Apostle, Reverend"
                    />
                  </FormGroup>

                  <FormGroup>
                    <FormLabel htmlFor="record-status">Publication status</FormLabel>
                    <SelectInput
                      id="record-status"
                      value={editor.status ?? "draft"}
                      onChange={(event) => setEditor({ ...editor, status: event.target.value as PublishStatus })}
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="archived">Archived</option>
                    </SelectInput>
                  </FormGroup>
                </div>
              ) : (
                <>
                  <div className="grid sm:grid-cols-2 gap-5">
                    <FormGroup>
                      <FormLabel htmlFor="record-status">Publication status</FormLabel>
                      <SelectInput
                        id="record-status"
                        value={editor.status ?? "draft"}
                        onChange={(event) => setEditor({ ...editor, status: event.target.value as PublishStatus })}
                      >
                        <option value="draft">Draft</option>
                        <option value="published">Publish</option>
                        <option value="archived">Archive</option>
                      </SelectInput>
                    </FormGroup>

                    {type === "sermons" ? (
                      <FormGroup>
                        <FormLabel htmlFor="record-date">Sermon Date</FormLabel>
                        <DatePicker
                          id="record-date"
                          value={editor.date ?? ""}
                          onChange={(nextDate) => {
                            setEditor({ ...editor, date: nextDate });
                            if (dateError) setDateError("");
                          }}
                          placeholder="DD-MM-YYYY"
                          disabled={saving}
                          error={dateError}
                        />
                        {dateError ? (
                          <FormErrorMessage>{dateError}</FormErrorMessage>
                        ) : (
                          <></>
                        )}
                      </FormGroup>
                    ) : (
                      <FormGroup>
                        <FormLabel htmlFor="record-date">Date or verified year</FormLabel>
                        <TextInput
                          id="record-date"
                          value={editor.date ?? ""}
                          onChange={(event) => setEditor({ ...editor, date: event.target.value })}
                          placeholder="DD-MM-YYYY"
                        />
                        <FormHelperText>
                          Format: DD-MM-YYYY (e.g. 20-09-2026) or verified year (e.g. 2005)
                        </FormHelperText>
                      </FormGroup>
                    )}
                  </div>

                  <div className="grid sm:grid-cols-2 gap-5">
                    <FormGroup>
                      <FormLabel htmlFor="record-category">Category or series</FormLabel>
                      <TextInput
                        id="record-category"
                        value={editor.category ?? ""}
                        onChange={(event) => setEditor({ ...editor, category: event.target.value })}
                        placeholder="e.g. Sunday Service"
                      />
                    </FormGroup>

                    {type === "sermons" && (
                      <FormGroup>
                        <FormLabel htmlFor="record-speaker">Speaker</FormLabel>
                        <SpeakerCombobox
                          id="record-speaker"
                          value={editor.speaker ?? ""}
                          onChange={(nextSpeaker) => setEditor({ ...editor, speaker: nextSpeaker })}
                          options={leadershipNames}
                          loading={leadershipLoading}
                          error={leadershipError}
                          onRetry={loadLeadershipNames}
                          placeholder="Select a leader or type speaker name"
                          disabled={saving}
                        />
                      </FormGroup>
                    )}
                  </div>
                </>
              )}

              {type === "sermons" && (
                <FormGroup>
                  <FormLabel htmlFor="record-scripture">Scripture reference</FormLabel>
                  <TextInput
                    id="record-scripture"
                    value={editor.scripture ?? ""}
                    onChange={(event) => setEditor({ ...editor, scripture: event.target.value })}
                    placeholder="e.g. John 3:16"
                  />
                </FormGroup>
              )}

              {/* Sermon Video Management Section */}
              {type === "sermons" && (
                <div className="border border-gray-200 rounded-xl p-5 bg-[#FAF9F7] space-y-4">
                  <div>
                    <span className="block text-sm font-semibold text-church-dark mb-1">
                      Sermon Video Source
                    </span>
                    <FormHelperText>
                      Choose whether to upload a video file directly from your computer or link to an external video provider.
                    </FormHelperText>
                  </div>

                  {/* Video Source Selector */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setVideoSourceType("upload")}
                      className={`px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all border ${videoSourceType === "upload"
                        ? "bg-[#A82626] text-white border-[#A82626] shadow-sm"
                        : "bg-white text-gray-700 border-gray-200 hover:border-gray-300"
                        }`}
                    >
                      Upload Video File
                    </button>
                    <button
                      type="button"
                      onClick={() => setVideoSourceType("external")}
                      className={`px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all border ${videoSourceType === "external"
                        ? "bg-[#A82626] text-white border-[#A82626] shadow-sm"
                        : "bg-white text-gray-700 border-gray-200 hover:border-gray-300"
                        }`}
                    >
                      External Video URL
                    </button>
                    <button
                      type="button"
                      onClick={() => setVideoSourceType("none")}
                      className={`px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all border ${videoSourceType === "none"
                        ? "bg-gray-800 text-white border-gray-800 shadow-sm"
                        : "bg-white text-gray-700 border-gray-200 hover:border-gray-300"
                        }`}
                    >
                      No Video
                    </button>
                  </div>

                  {/* Option A: Upload Video File */}
                  {videoSourceType === "upload" && (
                    <div className="space-y-3 pt-2">
                      {editor.videoUrl && (editor.videoFileName || editor.videoUrl.startsWith("/api/v1/videos/")) ? (
                        <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-xs uppercase tracking-wider text-emerald-700 font-semibold mb-0.5">
                                Current Video Attached
                              </p>
                              <p className="font-medium text-sm text-church-dark break-all">
                                {editor.videoFileName || "Uploaded video"}
                              </p>
                              {editor.videoSizeBytes && (
                                <p className="text-xs text-church-medium-gray mt-0.5">
                                  Size: {formatBytes(editor.videoSizeBytes)}
                                  {editor.videoMimeType && ` · ${editor.videoMimeType}`}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={handleRemoveVideo}
                              className="text-xs text-red-600 hover:text-red-800 font-medium px-2 py-1 rounded hover:bg-red-50 transition-colors"
                            >
                              Remove
                            </button>
                          </div>

                          <video
                            ref={previewVideoRef}
                            controls
                            playsInline
                            preload="metadata"
                            poster={activeThumbnail ? resolveMediaUrl(activeThumbnail) : undefined}
                            src={resolveMediaUrl(editor.videoUrl)}
                            className="w-full max-h-48 rounded bg-black object-contain"
                          />

                          <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={handleCaptureCurrentFrame}
                              disabled={thumbnailLoading || uploading}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A82626] hover:underline disabled:opacity-50"
                              title="Pause video at any point and use that frame as the sermon thumbnail"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
                                <circle cx="12" cy="13" r="4" />
                              </svg>
                              Capture current frame as thumbnail
                            </button>

                            <div className="flex items-center gap-3">
                              <span className="text-xs text-church-medium-gray">Want to replace this video?</span>
                              <label className={`text-xs font-semibold text-[#A82626] hover:underline ${uploading || thumbnailLoading ? "opacity-50 pointer-events-none" : "cursor-pointer"}`}>
                                Select replacement file
                                <input
                                  type="file"
                                  accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime"
                                  onChange={handleVideoFileChange}
                                  className="sr-only"
                                  disabled={uploading || thumbnailLoading}
                                />
                              </label>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="border-2 border-dashed border-gray-300 hover:border-[#A82626] rounded-xl p-6 text-center bg-white transition-colors">
                          <svg
                            className="mx-auto h-10 w-10 text-gray-400 mb-2"
                            stroke="currentColor"
                            fill="none"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={1.5}
                              d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                            />
                          </svg>
                          <label
                            htmlFor="sermon-video-upload"
                            className="relative cursor-pointer text-sm font-semibold text-[#A82626] hover:underline block"
                          >
                            <span>Choose a video file to upload</span>
                            <input
                              id="sermon-video-upload"
                              name="sermon-video-upload"
                              type="file"
                              accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime"
                              onChange={handleVideoFileChange}
                              className="sr-only"
                              disabled={uploading}
                            />
                          </label>
                          <p className="text-xs text-church-medium-gray mt-1">
                            MP4 (H.264 / AAC recommended), WebM, or MOV up to 200 MB
                          </p>
                        </div>
                      )}

                      {/* Upload Progress Bar */}
                      {uploading && (
                        <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-2">
                          <div className="flex justify-between text-xs font-semibold text-church-dark">
                            <span>Uploading video...</span>
                            <span>{uploadProgress ?? 0}%</span>
                          </div>
                          <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
                            <div
                              className="bg-[#A82626] h-2.5 rounded-full transition-all duration-200"
                              style={{ width: `${uploadProgress ?? 0}%` }}
                            />
                          </div>
                          <p className="text-xs text-church-medium-gray">
                            Please keep this window open while the file uploads and is validated.
                          </p>
                        </div>
                      )}

                      {uploadSuccess && (
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                          {uploadSuccess}
                        </div>
                      )}

                      {uploadError && (
                        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700" role="alert">
                          {uploadError}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Option B: External Video URL */}
                  {videoSourceType === "external" && (
                    <div className="space-y-2 pt-2">
                      <FormGroup>
                        <FormLabel htmlFor="record-video-url">External Video URL</FormLabel>
                        <TextInput
                          id="record-video-url"
                          type="url"
                          value={editor.videoUrl ?? ""}
                          onChange={(event) =>
                            setEditor({
                              ...editor,
                              videoUrl: event.target.value,
                              videoFileName: "",
                              videoSizeBytes: undefined,
                              videoMimeType: "",
                            })
                          }
                          placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                        />
                        <FormHelperText>
                          Paste a valid YouTube, Vimeo, or direct video link. The public player will automatically embed supported platforms.
                        </FormHelperText>
                      </FormGroup>
                    </div>
                  )}

                  {/* Option C: No Video */}
                  {videoSourceType === "none" && (
                    <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg text-xs text-church-medium-gray">
                      No video will be associated with this sermon. The public page will display the sermon overview, audio/scripture details, and cover image.
                    </div>
                  )}
                </div>
              )}

              {type === "events" && (
                <FormGroup>
                  <FormLabel htmlFor="record-location">Location</FormLabel>
                  <TextInput
                    id="record-location"
                    value={editor.location ?? ""}
                    onChange={(event) => setEditor({ ...editor, location: event.target.value })}
                    placeholder="e.g. Main Sanctuary"
                  />
                </FormGroup>
              )}

              {/* Sermon Thumbnail Management Section */}
              {type === "sermons" ? (
                <div className="border border-gray-200 rounded-xl p-5 bg-[#FAF9F7] space-y-4">
                  <div>
                    <span className="block text-sm font-semibold text-church-dark mb-1">
                      Sermon Thumbnail & Poster
                    </span>
                    <FormHelperText>
                      Automatically extracted from uploaded videos or customized using frames and uploaded images.
                    </FormHelperText>
                  </div>

                  {activeThumbnail ? (
                    <div className="bg-white border border-gray-200 rounded-lg p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                      <div className="flex gap-4 items-center min-w-0">
                        <div className="relative w-32 aspect-video bg-black rounded overflow-hidden flex-shrink-0 border border-gray-200">
                          <img
                            src={resolveMediaUrl(activeThumbnail)}
                            alt="Thumbnail preview"
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src =
                                "/images/woman-worshipping.jpg";
                            }}
                          />
                        </div>
                        <div className="min-w-0">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider mb-1 ${activeThumbnail.includes("/api/v1/thumbnails/")
                              ? "bg-purple-50 text-purple-800 border border-purple-200"
                              : "bg-blue-50 text-blue-800 border border-blue-200"
                              }`}
                          >
                            {activeThumbnail.includes("/api/v1/thumbnails/")
                              ? "Generated Video Thumbnail"
                              : "Custom Image"}
                          </span>
                          <p className="text-xs text-church-medium-gray truncate max-w-xs">
                            {activeThumbnail}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                        {isLocalUploadedVideo && (
                          <>
                            <button
                              type="button"
                              onClick={handleRegenerateThumbnail}
                              disabled={thumbnailLoading || uploading}
                              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-church-dark transition-colors disabled:opacity-50"
                            >
                              {thumbnailLoading ? "Generating..." : "Regenerate"}
                            </button>
                            <button
                              type="button"
                              onClick={handleCaptureCurrentFrame}
                              disabled={thumbnailLoading || uploading}
                              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-church-dark transition-colors disabled:opacity-50"
                              title="Uses the current playback position from the preview player above"
                            >
                              Capture Frame
                            </button>
                          </>
                        )}
                        <label className={`text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-church-dark transition-colors ${thumbnailLoading || uploading ? "opacity-50 pointer-events-none" : "cursor-pointer"}`}>
                          Upload Image
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                            onChange={handleCustomThumbnailUpload}
                            className="sr-only"
                            disabled={thumbnailLoading || uploading}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={handleRemoveThumbnail}
                          disabled={thumbnailLoading}
                          className="text-xs font-semibold px-2 py-1.5 text-red-600 hover:text-red-800 transition-colors disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white border-2 border-dashed border-gray-300 rounded-lg p-5 text-center space-y-3">
                      <p className="text-xs text-church-medium-gray">
                        {thumbnailPhase === "generating"
                          ? "Generating representative thumbnail from the uploaded video…"
                          : "No thumbnail currently set for this sermon."}
                      </p>
                      <div className="flex flex-wrap justify-center gap-2">
                        {isLocalUploadedVideo && (
                          <button
                            type="button"
                            onClick={handleRegenerateThumbnail}
                            disabled={thumbnailLoading || uploading}
                            className="text-xs font-semibold px-4 py-2 rounded-lg bg-[#A82626] text-white hover:bg-[#8f1f1f] transition-colors disabled:opacity-50"
                          >
                            {thumbnailLoading ? "Generating..." : "Generate from Video"}
                          </button>
                        )}
                        <label className={`text-xs font-semibold px-4 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-church-dark transition-colors ${thumbnailLoading || uploading ? "opacity-50 pointer-events-none" : "cursor-pointer"}`}>
                          Upload Custom Image
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                            onChange={handleCustomThumbnailUpload}
                            className="sr-only"
                            disabled={thumbnailLoading || uploading}
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {thumbnailPhase === "generating" && (
                    <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800 flex items-center gap-2" role="status">
                      <span className="inline-block w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin flex-shrink-0" />
                      <span>Generating thumbnail from uploaded video… Please wait.</span>
                    </div>
                  )}
                  {thumbnailSuccess && thumbnailPhase !== "generating" && (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800" role="status">
                      {thumbnailSuccess}
                    </div>
                  )}
                  {thumbnailError && thumbnailPhase !== "generating" && (
                    <div
                      className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex flex-wrap items-center justify-between gap-2"
                      role="alert"
                    >
                      <span>{thumbnailError}</span>
                      {isLocalUploadedVideo && (
                        <button
                          type="button"
                          onClick={handleRegenerateThumbnail}
                          disabled={thumbnailLoading || uploading}
                          className="font-semibold underline hover:text-red-900 whitespace-nowrap"
                        >
                          Retry generation
                        </button>
                      )}
                    </div>
                  )}

                  {/* <div className="pt-2 border-t border-gray-200">
                    <label
                      htmlFor="record-image"
                      className="block text-xs font-medium text-church-medium-gray mb-1"
                    >
                      Or enter custom image URL directly:
                    </label>
                    <TextInput
                      id="record-image"
                      type="text"
                      value={customThumbnailUrl}
                      onChange={(event) => handleCustomUrlChange(event.target.value)}
                      placeholder="https://images.unsplash.com/… or /images/…"
                      error={customUrlError}
                    />
                    {customUrlError && (
                      <p className="mt-1 text-xs text-red-600" role="alert">
                        {customUrlError}
                      </p>
                    )}
                    <p className="text-[11px] text-church-medium-gray mt-1">
                      Optional. Accepts absolute URLs (e.g. https://example.com/image.jpg) or application paths (e.g. /api/v1/thumbnails/...).
                    </p>
                  </div> */}
                </div>
              ) : (
                <ImageUploadField
                  id="record-image"
                  label={getImageFieldConfig(type).label}
                  helperText={getImageFieldConfig(type).helperText}
                  aspectRatio={getImageFieldConfig(type).aspectRatio}
                  value={editor.image ?? ""}
                  onChange={(url) => {
                    setEditor({ ...editor, image: url });
                    if (customUrlError) setCustomUrlError("");
                  }}
                  error={customUrlError}
                  disabled={uploading || saving}
                />
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={closeEditor}
                  disabled={uploading || saving || thumbnailPhase === "generating"}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saving || uploading || thumbnailPhase === "generating"}
                >
                  {saving
                    ? "Saving…"
                    : uploading
                      ? "Uploading video…"
                      : thumbnailPhase === "generating"
                        ? "Generating thumbnail…"
                        : "Save record"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
