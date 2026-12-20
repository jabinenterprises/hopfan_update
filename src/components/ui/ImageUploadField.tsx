import React, { useRef, useState, useEffect } from "react";
import { UploadCloud, Image as ImageIcon, CheckCircle2, AlertCircle, X, RefreshCw, Link as LinkIcon } from "lucide-react";
import { api } from "../../api/client";
import { validateImageUrl } from "../../utils/urlValidator";
import { resolveMediaUrl } from "../../utils/mediaUrl";

export interface ImageUploadFieldProps {
  id?: string;
  label?: string;
  required?: boolean;
  value?: string;
  onChange: (url: string) => void;
  helperText?: string;
  error?: string;
  disabled?: boolean;
  aspectRatio?: "portrait" | "landscape" | "auto";
  maxSizeBytes?: number;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

export default function ImageUploadField({
  id = "image-upload-field",
  label = "Image",
  required = false,
  value = "",
  onChange,
  helperText,
  error: parentError,
  disabled = false,
  aspectRatio = "auto",
  maxSizeBytes = 5 * 1024 * 1024, // 5 MB default
}: ImageUploadFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [fileMeta, setFileMeta] = useState<{ name: string; size?: number } | null>(null);
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualUrl, setManualUrl] = useState(value);
  const [manualError, setManualError] = useState("");

  // Sync manual input when value changes externally
  useEffect(() => {
    setManualUrl(value || "");
  }, [value]);

  const allowedMimeTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  const allowedExtensions = [".jpg", ".jpeg", ".png", ".webp", ".gif"];

  const handleFile = async (file: File) => {
    // Client-side format validation
    const ext = "." + (file.name.split(".").pop() || "").toLowerCase();
    const isValidFormat =
      allowedMimeTypes.includes(file.type.toLowerCase()) ||
      allowedExtensions.includes(ext);

    if (!isValidFormat) {
      setUploadError(
        `Unsupported file format "${ext || file.type}". Supported formats: JPEG, PNG, WebP, GIF.`
      );
      return;
    }

    // Client-side size validation
    if (file.size > maxSizeBytes) {
      setUploadError(
        `The selected image (${formatBytes(file.size)}) exceeds the maximum limit of ${formatBytes(maxSizeBytes)}. Please choose a smaller file.`
      );
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setUploadError("");
    setUploadSuccess("");

    try {
      const result = await api.uploadImage(file, (percent) => {
        setUploadProgress(percent);
      });

      onChange(result.url);
      setFileMeta({
        name: result.originalName || file.name,
        size: result.size || file.size,
      });
      setUploadSuccess(`Image "${result.originalName || file.name}" uploaded successfully!`);
    } catch (err: any) {
      console.error("Image upload error:", err);
      setUploadError(err?.message || "Failed to upload image. Please try again.");
    } finally {
      setUploading(false);
      setUploadProgress(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const onFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !uploading) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled || uploading) return;

    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const handleRemoveImage = () => {
    onChange("");
    setFileMeta(null);
    setUploadSuccess("");
    setUploadError("");
    setManualUrl("");
    setManualError("");
  };

  const handleManualUrlCommit = (rawUrl: string) => {
    setManualUrl(rawUrl);
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      setManualError("");
      onChange("");
      return;
    }

    const check = validateImageUrl(trimmed, false);
    if (!check.isValid) {
      setManualError(check.error || "Please enter a valid image URL or path.");
    } else {
      setManualError("");
      onChange(trimmed);
      setFileMeta(null);
    }
  };

  // Determine filename / label for existing value
  const displayName = fileMeta?.name || (value ? value.split("/").pop() || "Current Image" : "");
  const isUploadedMedia = value.startsWith("/api/v1/images/") || value.startsWith("/images/");

  // Aspect ratio classes for preview
  const getAspectRatioClasses = () => {
    switch (aspectRatio) {
      case "portrait":
        return "w-44 max-w-full aspect-[3/4] object-cover";
      case "landscape":
        return "w-full max-w-sm aspect-video object-cover";
      case "auto":
      default:
        return "max-h-56 max-w-full object-contain";
    }
  };

  return (
    <div className="admin-form-group">
      {/* Field Label */}
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="admin-label">
          <span>{label}</span>
          {required && <span className="admin-label-required" aria-hidden="true">*</span>}
        </label>
        <button
          type="button"
          onClick={() => setShowManualInput(!showManualInput)}
          className="text-xs text-church-medium-gray hover:text-church-charcoal inline-flex items-center gap-1 transition-colors underline focus:outline-none focus:ring-1 focus:ring-church-red rounded"
        >
          <LinkIcon className="w-3 h-3" />
          {showManualInput ? "Hide manual URL" : "Or enter URL manually"}
        </button>
      </div>

      {/* Hidden Native File Input */}
      <input
        ref={fileInputRef}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={onFileInputChange}
        disabled={disabled || uploading}
        className="sr-only"
        aria-describedby={helperText ? `${id}-helper` : undefined}
      />

      {/* Manual URL input fallback (when toggled) */}
      {showManualInput && (
        <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg space-y-1.5 transition-all">
          <label htmlFor={`${id}-manual`} className="block text-xs font-medium text-gray-700">
            Image URL or application path
          </label>
          <div className="flex gap-2">
            <input
              id={`${id}-manual`}
              type="text"
              value={manualUrl}
              onChange={(e) => handleManualUrlCommit(e.target.value)}
              placeholder="https://example.com/image.jpg or /images/..."
              disabled={disabled || uploading}
              className={`admin-field text-xs py-1.5 ${manualError ? "has-error" : ""}`}
            />
          </div>
          {manualError && (
            <p className="text-xs text-red-600" role="alert">
              {manualError}
            </p>
          )}
          <p className="text-[11px] text-church-medium-gray">
            Supports external HTTPS links and existing local application paths.
          </p>
        </div>
      )}

      {/* Main Upload / Preview Area */}
      {value ? (
        /* Image Preview Box */
        <div className="p-4 border border-gray-200 rounded-xl bg-white shadow-xs">
          <div className="flex flex-col sm:flex-row gap-4 items-start">
            {/* Image Thumbnail Container */}
            <div className="relative rounded-lg overflow-hidden border border-gray-100 bg-gray-50 flex items-center justify-center shrink-0 shadow-2xs">
              <img
                src={resolveMediaUrl(value)}
                alt="Selected preview"
                className={`rounded-md transition-opacity duration-200 ${getAspectRatioClasses()}`}
                onError={(e) => {
                  // Fallback if image fails to render
                  (e.target as HTMLElement).style.display = "none";
                }}
              />
            </div>

            {/* Image Details and Controls */}
            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-church-charcoal truncate max-w-xs" title={displayName}>
                      {displayName}
                    </p>
                    {isUploadedMedia ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" />
                        Uploaded to server
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-sky-50 text-sky-700 px-2 py-0.5 rounded-full border border-sky-200">
                        <LinkIcon className="w-3 h-3" />
                        External / Saved URL
                      </span>
                    )}
                  </div>
                  {fileMeta?.size && (
                    <p className="text-xs text-church-medium-gray mt-0.5">
                      File size: {formatBytes(fileMeta.size)}
                    </p>
                  )}
                  <p className="text-[11px] text-church-medium-gray font-mono truncate mt-1" title={value}>
                    {value}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={disabled || uploading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-church-charcoal bg-gray-100 hover:bg-gray-200 rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-church-red disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Replace image
                </button>
                <button
                  type="button"
                  onClick={handleRemoveImage}
                  disabled={disabled || uploading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 disabled:opacity-50 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Empty / Dropzone Area */
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => !uploading && !disabled && fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !uploading && !disabled) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          tabIndex={disabled || uploading ? -1 : 0}
          role="button"
          aria-label="Upload image from your device"
          className={`relative border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-church-red ${
            isDragging
              ? "border-church-red bg-red-50/50 scale-[1.005]"
              : "border-gray-300 hover:border-church-red hover:bg-gray-50/70 bg-white"
          } ${disabled ? "opacity-50 cursor-not-allowed bg-gray-50" : ""}`}
        >
          <div className="flex flex-col items-center justify-center space-y-3">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
              isDragging ? "bg-red-100 text-church-red" : "bg-gray-100 text-gray-500"
            }`}>
              {uploading ? (
                <RefreshCw className="w-6 h-6 animate-spin text-church-red" />
              ) : (
                <UploadCloud className="w-6 h-6" />
              )}
            </div>

            <div className="space-y-1">
              <p className="text-sm font-medium text-church-charcoal">
                <span className="text-church-red font-semibold hover:underline">Click to upload</span> or drag and drop
              </p>
              <p className="text-xs text-church-medium-gray">
                JPEG, PNG, WebP, or GIF (max 5 MB)
              </p>
            </div>

            <button
              type="button"
              disabled={disabled || uploading}
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-church-red hover:bg-church-deep-red rounded-md shadow-xs transition-colors cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Choose image
            </button>
          </div>
        </div>
      )}

      {/* Progress Bar (during upload) */}
      {uploading && (
        <div className="mt-2 space-y-1">
          <div className="flex justify-between text-xs text-church-charcoal">
            <span className="font-medium flex items-center gap-1.5">
              <RefreshCw className="w-3 h-3 animate-spin text-church-red" />
              Uploading image to server…
            </span>
            <span className="font-semibold text-church-red">
              {uploadProgress !== null ? `${uploadProgress}%` : "Processing…"}
            </span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-church-red h-full rounded-full transition-all duration-300"
              style={{ width: `${uploadProgress ?? 15}%` }}
            />
          </div>
        </div>
      )}

      {/* Success Notification */}
      {uploadSuccess && !uploading && (
        <div className="mt-2 flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{uploadSuccess}</span>
        </div>
      )}

      {/* Error Notifications */}
      {(uploadError || parentError) && (
        <div className="mt-2 flex items-start gap-1.5 text-xs text-red-700 bg-red-50 p-2.5 rounded-lg border border-red-200" role="alert">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
          <div className="flex-1">
            <span>{uploadError || parentError}</span>
            {uploadError && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="ml-2 font-semibold underline text-red-800 hover:text-red-900 focus:outline-none"
              >
                Retry upload
              </button>
            )}
          </div>
        </div>
      )}

      {/* Field Helper Text */}
      {helperText && !uploadError && !parentError && (
        <p id={`${id}-helper`} className="admin-helper-text">
          {helperText}
        </p>
      )}
    </div>
  );
}
