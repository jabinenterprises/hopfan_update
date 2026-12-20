import { useEffect, useState } from "react";
import { events as defaultEvents } from "../data/church";
import { Calendar, MapPin, User } from "lucide-react";
import { api } from "../api/client";
import type { ContentRecord } from "../api/types";
import { resolveMediaUrl } from "../utils/mediaUrl";

export default function Events() {
  const [items, setItems] = useState<any[]>(defaultEvents);

  useEffect(() => {
    api
      .listPublished("events")
      .then((records: ContentRecord[]) => {
        if (records && records.length > 0) {
          const mapped = records.map((r) => ({
            id: r.id,
            title: r.title,
            description: r.summary,
            image: r.image || "/images/podium.jpeg",
            date: r.date || "Sunday",
            location: r.location || "Mtwapa, Mombasa",
            speaker: r.speaker || "Apostle Stephen Karisa Iha",
            category: r.category || "Worship",
          }));
          setItems(mapped);
        }
      })
      .catch((err) => console.error("Could not fetch events:", err));
  }, []);

  return (
    <main>
      <div className="relative bg-[#111111] pt-32 pb-20">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-20"
          style={{
            backgroundImage: "url(/images/children-ministry.jpeg)",
          }}
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-[#A82626] text-xs font-sans uppercase tracking-[0.25em] mb-4">
            What's Happening
          </p>
          <h1 className="font-serif text-5xl lg:text-6xl font-bold text-white">
            Events
          </h1>
          <p className="text-white/60 font-sans text-lg mt-4">
            Join us for worship, fellowship, outreach and more.
          </p>
        </div>
      </div>

      <section className="py-20 bg-[#F8F6F3]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {items.map((event) => (
              <div
                key={event.id}
                className="bg-white rounded-lg overflow-hidden border border-gray-100 hover:shadow-md transition-shadow"
              >
                <div className="relative aspect-video overflow-hidden bg-[#E8D5D5]">
                  <img
                    src={resolveMediaUrl(event.image)}
                    alt={event.title}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-black/40 to-transparent" />
                  <div className="absolute top-3 left-3">
                    <span className="bg-white/90 text-[#A82626] text-xs font-sans uppercase tracking-wider px-2.5 py-1 rounded font-medium">
                      {event.category}
                    </span>
                  </div>
                </div>
                <div className="p-6">
                  <h3 className="font-serif text-xl font-semibold text-[#111111] mb-2">
                    {event.title}
                  </h3>
                  <p className="text-[#6B7280] font-sans text-sm mb-4 leading-relaxed">
                    {event.description}
                  </p>
                  <div className="space-y-2 pt-4 border-t border-gray-100 text-xs font-sans text-[#6B7280]">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#A82626] flex-shrink-0" />
                      <span>{event.date}</span>
                    </div>
                    {event.location && (
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-[#A82626] flex-shrink-0" />
                        <span>{event.location}</span>
                      </div>
                    )}
                    {event.speaker && (
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-[#A82626] flex-shrink-0" />
                        <span>{event.speaker}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
