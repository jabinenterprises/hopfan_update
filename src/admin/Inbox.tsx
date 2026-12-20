import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router";
import { api } from "../api/client";
import type { Submission, SubmissionStatus, SubmissionType } from "../api/types";
import Button from "../components/ui/Button";
import { FormGroup, FormLabel, SelectInput, Textarea } from "../components/ui/FormControls";

export default function Inbox() {
  const type = (useParams().type === "contact" ? "contact" : "prayer") as SubmissionType;
  const title = type === "contact" ? "Contact messages" : "Prayer requests";
  const [items, setItems] = useState<Submission[]>([]);
  const [selected, setSelected] = useState<Submission | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await api.listSubmissions(type, { search, status, pageSize: 100 });
      setItems(result.data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Submissions could not be loaded.");
    }
  }, [search, status, type]);

  useEffect(() => { load(); setSelected(null); }, [load]);

  const update = async (item: Submission, patch: Partial<Submission>) => {
    const next = await api.updateSubmission(item.id, patch);
    setSelected(next);
    await load();
  };

  const open = async (item: Submission) => {
    setSelected(item);
    if (!item.read) await update(item, { read: true });
  };

  return (
    <main>
      <div className="mb-8"><p className="admin-eyebrow">Communication inbox</p><h1 className="admin-title">{title}</h1><p className="admin-subtitle">{type === "prayer" ? "Private submissions are restricted to authorized ministry care." : "Review visitor enquiries and track follow-up."}</p></div>
      {error && <div className="admin-error mb-6">{error}</div>}
      <div className="grid xl:grid-cols-[minmax(0,1fr)_24rem] gap-6">
        <section className="admin-panel">
          <div className="grid sm:grid-cols-[1fr_11rem] gap-3 mb-5">
            <input className="admin-field" type="search" aria-label={`Search ${title}`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search sender or subject…" />
            <select className="admin-field" aria-label="Filter status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option value="new">New</option><option value="in-review">In review</option><option value="responded">Responded</option><option value="archived">Archived</option></select>
          </div>
          {items.length ? <div className="divide-y divide-gray-100">{items.map((item) => (
            <button key={item.id} className={`w-full text-left py-4 px-3 rounded-lg hover:bg-church-off-white ${selected?.id === item.id ? "bg-church-off-white" : ""}`} onClick={() => open(item)}>
              <div className="flex items-center justify-between gap-4"><p className={`${item.read ? "font-medium" : "font-bold"}`}>{item.name}</p><time className="text-xs text-church-medium-gray">{new Date(item.createdAt).toLocaleDateString()}</time></div>
              <p className="text-sm text-church-medium-gray mt-1 line-clamp-1">{item.subject || item.message}</p>
              <span className={`admin-status admin-status--${item.status} mt-2`}>{item.status}</span>
            </button>
          ))}</div> : <div className="admin-empty"><p className="font-medium text-church-dark">Inbox is clear</p><p>No {title.toLowerCase()} match this view.</p></div>}
        </section>

        <aside className="admin-panel h-fit xl:sticky xl:top-32">
          {selected ? (
            <>
              <p className="admin-eyebrow">{selected.confidential ? "Confidential request" : selected.type}</p>
              <h2 className="font-serif text-2xl font-semibold mb-1">{selected.subject || selected.name}</h2>
              <p className="text-sm text-church-medium-gray mb-5">{selected.name}{selected.email ? ` · ${selected.email}` : ""}</p>
              <div className="bg-church-off-white rounded-lg p-4 text-sm leading-relaxed whitespace-pre-wrap mb-5">{selected.message}</div>
              <FormGroup className="mb-4">
                <FormLabel htmlFor="submission-status">Status</FormLabel>
                <SelectInput
                  id="submission-status"
                  value={selected.status}
                  onChange={(event) => update(selected, { status: event.target.value as SubmissionStatus })}
                >
                  <option value="new">New</option>
                  <option value="in-review">In review</option>
                  <option value="responded">Responded</option>
                  <option value="archived">Archived</option>
                </SelectInput>
              </FormGroup>
              <FormGroup className="mb-4">
                <FormLabel htmlFor="internal-notes">Internal notes</FormLabel>
                <Textarea
                  id="internal-notes"
                  rows={4}
                  value={selected.internalNotes ?? ""}
                  onChange={(event) => setSelected({ ...selected, internalNotes: event.target.value })}
                />
              </FormGroup>
              <Button className="w-full" onClick={() => update(selected, { internalNotes: selected.internalNotes })}>Save notes</Button>
              {selected.email && type === "contact" && <a className="block text-center text-sm text-church-red mt-4" href={`mailto:${encodeURIComponent(selected.email)}?subject=${encodeURIComponent(`Re: ${selected.subject ?? "Your message to HOFPAN"}`)}`}>Open email reply</a>}
            </>
          ) : <div className="admin-empty"><p className="font-medium text-church-dark">Select a submission</p><p>Message contents are never shown on overview cards.</p></div>}
        </aside>
      </div>
    </main>
  );
}
