import { useEffect, useState } from "react";
import { leadership as defaultLeadership } from "../data/church";
import SectionHeading from "../components/ui/SectionHeading";
import { api } from "../api/client";
import type { ContentRecord } from "../api/types";
import { resolveMediaUrl } from "../utils/mediaUrl";

export default function Leadership() {
  const [items, setItems] = useState<any[]>(defaultLeadership);

  useEffect(() => {
    api
      .listPublished("leadership")
      .then((records: ContentRecord[]) => {
        if (records && records.length > 0) {
          const mapped = records.map((r) => ({
            id: r.id,
            name: r.title,
            title: r.category || "Senior Pastor & Founder",
            bio: r.summary,
            photo: r.image || "/images/apostle.jpeg",
            ministryFocus: "Prayer, Evangelism, Community Impact",
            contact: { email: "kkarisa810@gmail.com", phone: "+254 729 870 123" },
          }));
          setItems(mapped);
        }
      })
      .catch((err) => console.error("Could not fetch leadership:", err));
  }, []);

  return (
    <main>
      <div className="relative bg-[#111111] pt-32 pb-20">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-20"
          style={{
            backgroundImage: "url(/images/apostle.jpeg)",
          }}
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-[#A82626] text-xs font-sans uppercase tracking-[0.25em] mb-4">
            Meet the Team
          </p>
          <h1 className="font-serif text-5xl lg:text-6xl font-bold text-white">
            Leadership
          </h1>
          <p className="text-white/60 font-sans text-lg mt-4">
            Led by faith, shaped by prayer, committed to all nations.
          </p>
        </div>
      </div>

      <section className="py-20 bg-[#F8F6F3]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {items.map((leader) => (
            <div
              key={leader.id}
              className="bg-white rounded-xl overflow-hidden border border-gray-100 shadow-sm max-w-4xl mx-auto"
            >
              <div className="grid grid-cols-1 md:grid-cols-5">
                {/* Portrait */}
                <div className="md:col-span-2 relative">
                  <div className="aspect-[3/4] md:h-full bg-[#E8D5D5] overflow-hidden">
                    <img
                      src={resolveMediaUrl(leader.photo)}
                      alt={leader.name}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#A82626]/30 to-transparent md:bg-gradient-to-r" />
                  </div>
                </div>

                {/* Content */}
                <div className="md:col-span-3 p-8 lg:p-12 flex flex-col justify-center">
                  <p className="text-[#A82626] text-xs font-sans uppercase tracking-widest mb-3">
                    {leader.title}
                  </p>
                  <h2 className="font-serif text-3xl lg:text-4xl font-bold text-[#111111] mb-6">
                    {leader.name}
                  </h2>
                  <div className="w-12 h-0.5 bg-[#A82626] mb-8" />
                  <p className="text-[#6B7280] font-sans text-base leading-relaxed mb-6">
                    {leader.bio}
                  </p>
                  {leader.ministryFocus && (
                    <p className="text-[#6B7280] font-sans text-sm">
                      <span className="text-[#111111] font-medium">Focus:</span>{" "}
                      {leader.ministryFocus}
                    </p>
                  )}
                  {leader.contact && (
                    <div className="mt-6 pt-6 border-t border-gray-100 flex flex-wrap gap-4 text-xs font-sans text-[#6B7280]">
                      {leader.contact.email && (
                        <a
                          href={`mailto:${leader.contact.email}`}
                          className="hover:text-[#A82626] transition-colors"
                        >
                          {leader.contact.email}
                        </a>
                      )}
                      {leader.contact.phone && (
                        <a
                          href={`tel:${leader.contact.phone}`}
                          className="hover:text-[#A82626] transition-colors"
                        >
                          {leader.contact.phone}
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
