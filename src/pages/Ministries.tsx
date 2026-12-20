import { useEffect, useState } from "react";
import { ministries as defaultMinistries } from "../data/church";
import SectionHeading from "../components/ui/SectionHeading";
import { api } from "../api/client";
import type { ContentRecord } from "../api/types";
import { resolveMediaUrl } from "../utils/mediaUrl";

export default function Ministries() {
  const [items, setItems] = useState<any[]>(defaultMinistries);

  useEffect(() => {
    api
      .listPublished("ministries")
      .then((records: ContentRecord[]) => {
        if (records && records.length > 0) {
          const mapped = records.map((r) => ({
            id: r.id,
            name: r.title,
            description: r.summary,
            image: r.image || "/images/children-ministry.jpeg",
            audience: r.category || "All",
            meetingInfo: "Sundays and throughout the week",
          }));
          setItems(mapped);
        }
      })
      .catch((err) => console.error("Could not fetch ministries:", err));
  }, []);

  return (
    <main>
      <div className="relative bg-[#111111] pt-32 pb-20">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-20"
          style={{ backgroundImage: "url(/images/children-ministry.jpeg)" }}
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-[#A82626] text-xs font-sans uppercase tracking-[0.25em] mb-4">
            Community Impact
          </p>
          <h1 className="font-serif text-5xl lg:text-6xl font-bold text-white">
            Our Ministries
          </h1>
          <p className="text-white/60 font-sans text-lg mt-4 max-w-2xl">
            Serving every generation through prayer, care, education, outreach
            and fellowship.
          </p>
        </div>
      </div>

      <section className="py-20 bg-[#F8F6F3]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {items.map((ministry) => (
              <div
                key={ministry.id}
                className="bg-white rounded-lg overflow-hidden border border-gray-100 hover:shadow-md transition-shadow"
              >
                <div className="relative aspect-video overflow-hidden bg-[#E8D5D5]">
                  <img
                    src={resolveMediaUrl(ministry.image)}
                    alt={ministry.name}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-black/50 to-transparent" />
                </div>
                <div className="p-6">
                  <h3 className="font-serif text-xl font-semibold text-[#111111] mb-3">
                    {ministry.name}
                  </h3>
                  <p className="text-[#6B7280] font-sans text-sm leading-relaxed mb-4">
                    {ministry.description}
                  </p>
                  <div className="pt-4 border-t border-gray-100 space-y-1.5">
                    {ministry.audience && ministry.audience !== "All" && (
                      <p className="text-xs font-sans text-[#6B7280]">
                        <span className="text-[#111111] font-medium">For:</span>{" "}
                        {ministry.audience}
                      </p>
                    )}
                    {ministry.meetingInfo && (
                      <p className="text-xs font-sans text-[#6B7280]">
                        <span className="text-[#111111] font-medium">Meets:</span>{" "}
                        {ministry.meetingInfo}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-16 bg-white rounded-2xl border border-gray-100 p-8 sm:p-12 text-center">
            <SectionHeading
              eyebrow="Get Involved"
              title="Find Your Place to Serve"
              subtitle="God has gifted each person uniquely. Whether your passion is children, music, prayer, hospitality or community care, there is a place for you to grow and serve at HOPFAN."
            />
            <div className="mt-8">
              <a
                href="/contact"
                className="inline-flex items-center justify-center px-8 py-4 bg-[#A82626] text-white font-sans text-xs uppercase tracking-widest rounded hover:bg-[#8a1f1f] transition-colors"
              >
                Connect With a Ministry
              </a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
