import { useEffect, useState } from "react";
import { useParams, Link } from "react-router";
import { api } from "../api/client";
import type { ContentRecord } from "../api/types";
import { formatDisplayDate } from "../utils/dateFormatter";
import { resolveMediaUrl } from "../utils/mediaUrl";

const DEFAULT_SERMON_IMAGE =
  "https://images.unsplash.com/photo-1504052434569-70ad5836ab65?w=1200&h=675&fit=crop&auto=format";

function getVideoSources(videoUrl: string, reportedMime?: string): Array<{ src: string; type?: string }> {
  const resolved = resolveMediaUrl(videoUrl);
  if (!resolved) return [];
  const cleanPath = resolved.split("?")[0].split("#")[0].toLowerCase();

  if (cleanPath.endsWith(".webm")) {
    return [{ src: resolved, type: "video/webm" }];
  }
  if (cleanPath.endsWith(".mov")) {
    // Provide QuickTime MIME plus a typeless fallback so Chromium/Edge can sniff H.264/AAC inside MOV containers
    return [
      { src: resolved, type: "video/quicktime" },
      { src: resolved },
    ];
  }
  if (cleanPath.endsWith(".mp4") || cleanPath.endsWith(".m4v")) {
    return [{ src: resolved, type: "video/mp4" }];
  }
  if (reportedMime && reportedMime !== "application/octet-stream") {
    return [{ src: resolved, type: reportedMime }, { src: resolved }];
  }
  return [{ src: resolved }];
}

export default function SermonDetail() {
  const { id } = useParams();
  const [sermons, setSermons] = useState<ContentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [videoError, setVideoError] = useState(false);

  useEffect(() => {
    api.listPublished("sermons").then(setSermons).finally(() => setLoading(false));
  }, []);

  const sermon = sermons.find((s) => s.id === id);
  const rawVideoUrl = sermon?.videoUrl?.trim() || "";
  const resolvedVideoUrl = resolveMediaUrl(rawVideoUrl);
  const posterUrl = resolveMediaUrl(sermon?.image) || "";

  useEffect(() => {
    setVideoError(false);
  }, [id, rawVideoUrl]);

  if (loading) {
    return <main className="pt-32 pb-20 min-h-screen bg-[#F8F6F3] text-center text-[#6B7280]">Loading sermon…</main>;
  }

  if (!sermon) {
    return (
      <main className="pt-32 pb-20 min-h-screen bg-[#F8F6F3]">
        <div className="max-w-2xl mx-auto px-4 text-center">
          <h1 className="font-serif text-3xl text-[#111111] mb-4">Sermon not found</h1>
          <Link to="/sermons" className="text-[#A82626] font-sans text-sm hover:underline">
            ← Back to Sermons
          </Link>
        </div>
      </main>
    );
  }

  const related = sermons.filter((s) => s.id !== id).slice(0, 2);

  return (
    <main className="bg-[#F8F6F3]">
      <div className="pt-24 bg-[#111111]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-0">
          <Link to="/sermons" className="inline-flex items-center gap-2 text-white/50 text-xs font-sans uppercase tracking-widest hover:text-white transition-colors mb-8">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M10 3L5 8l5 5" />
            </svg>
            All Sermons
          </Link>

          {/* Video Player Area */}
          <div className="relative bg-black rounded-t-lg overflow-hidden aspect-video shadow-2xl">
            {rawVideoUrl && resolvedVideoUrl ? (
              (() => {
                const ytMatch = rawVideoUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
                const vimeoMatch = rawVideoUrl.match(/vimeo\.com\/(?:channels\/(?:\w+\/)?|groups\/([^\/]*)\/videos\/|album\/(\d+)\/video\/|video\/|)(\d+)/);

                if (ytMatch && ytMatch[1]) {
                  return (
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${ytMatch[1]}?rel=0`}
                      title={sermon.title}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  );
                }

                if (vimeoMatch && (vimeoMatch[3] || vimeoMatch[1])) {
                  const vimeoId = vimeoMatch[3] || vimeoMatch[1];
                  return (
                    <iframe
                      src={`https://player.vimeo.com/video/${vimeoId}?dnt=1`}
                      title={sermon.title}
                      className="w-full h-full border-0"
                      allow="autoplay; fullscreen; picture-in-picture"
                      allowFullScreen
                    />
                  );
                }

                if (videoError) {
                  return (
                    <div className="relative w-full h-full flex items-center justify-center bg-black">
                      <img
                        src={posterUrl || DEFAULT_SERMON_IMAGE}
                        alt={sermon.title}
                        className="w-full h-full object-cover opacity-35"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.src !== DEFAULT_SERMON_IMAGE) img.src = DEFAULT_SERMON_IMAGE;
                        }}
                      />
                      <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center p-6 text-center">
                        <h3 className="text-white font-serif text-lg font-medium mb-2">
                          Video could not be played in this browser
                        </h3>
                        <p className="text-white/70 text-xs sm:text-sm font-sans max-w-md mb-4">
                          The video format or network connection prevented playback. You can retry or download the file directly.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={() => setVideoError(false)}
                            className="px-4 py-2 rounded bg-[#A82626] text-white text-xs font-sans uppercase tracking-wider hover:bg-[#8a1f1f] transition-colors"
                          >
                            Retry Playback
                          </button>
                          <a
                            href={resolvedVideoUrl}
                            download
                            target="_blank"
                            rel="noreferrer"
                            className="px-4 py-2 rounded border border-white/40 text-white text-xs font-sans uppercase tracking-wider hover:bg-white/10 transition-colors"
                          >
                            Download Video
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                }

                const sources = getVideoSources(rawVideoUrl, sermon.videoMimeType);

                return (
                  <video
                    key={resolvedVideoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    poster={posterUrl || undefined}
                    onError={() => setVideoError(true)}
                    className="w-full h-full object-contain bg-black"
                  >
                    {sources.map((srcObj, idx) => (
                      <source key={`${srcObj.src}-${srcObj.type || idx}`} src={srcObj.src} type={srcObj.type} />
                    ))}
                    <p className="text-white text-sm p-4 text-center">
                      Your browser does not support HTML5 video. You can{" "}
                      <a href={resolvedVideoUrl} download className="text-[#A82626] underline">
                        download the video file directly
                      </a>
                      .
                    </p>
                  </video>
                );
              })()
            ) : (
              <div className="relative w-full h-full flex items-center justify-center">
                <img
                  src={posterUrl || DEFAULT_SERMON_IMAGE}
                  alt={sermon.title}
                  className="w-full h-full object-cover opacity-50"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== DEFAULT_SERMON_IMAGE) img.src = DEFAULT_SERMON_IMAGE;
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex flex-col items-center justify-center p-6 text-center">
                  <div className="w-16 h-16 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center mb-3">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="8" x2="12" y2="12" />
                      <line x1="12" y1="16" x2="12.01" y2="16" />
                    </svg>
                  </div>
                  <h3 className="text-white font-serif text-lg font-medium">No Video Recording Available</h3>
                  <p className="text-white/60 text-xs sm:text-sm font-sans max-w-md mt-1">
                    This message was delivered in-person. Read the scripture and sermon summary below.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
          {/* Main */}
          <div className="lg:col-span-2">
            <p className="text-[#A82626] text-xs font-sans uppercase tracking-widest mb-3">{sermon.category}</p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#111111] mb-4">{sermon.title}</h1>
            <div className="flex flex-wrap gap-4 text-sm font-sans text-[#6B7280] mb-8">
              <span>{sermon.speaker}</span>
              <span>·</span>
              <span>{formatDisplayDate(sermon.date, "Date to be confirmed")}</span>
              <span>·</span>
              <span>{sermon.scripture}</span>
            </div>
            <p className="text-[#6B7280] font-sans text-base leading-relaxed">{sermon.summary}</p>
          </div>
        </div>

        {/* Related */}
        {related.length > 0 && (
          <div className="mt-16">
            <h2 className="font-serif text-2xl font-semibold text-[#111111] mb-8">Related Sermons</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {related.map((s) => (
                <Link
                  key={s.id}
                  to={`/sermons/${s.id}`}
                  className="group flex gap-4 bg-white rounded-lg p-4 border border-gray-100 hover:shadow-md transition-all"
                >
                  <div className="w-24 h-16 rounded overflow-hidden flex-shrink-0 bg-[#E8D5D5]">
                    <img
                      src={resolveMediaUrl(s.image) || DEFAULT_SERMON_IMAGE}
                      alt={s.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (img.src !== DEFAULT_SERMON_IMAGE) img.src = DEFAULT_SERMON_IMAGE;
                      }}
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-serif text-sm font-semibold text-[#111111] group-hover:text-[#A82626] transition-colors line-clamp-2">
                      {s.title}
                    </h3>
                    <p className="text-[#6B7280] text-xs font-sans mt-1">{s.scripture}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
