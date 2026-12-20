import { useEffect, useState } from "react";
import { Link } from "react-router";
import { api } from "../api/client";
import type { AuditEntry, DashboardMetrics } from "../api/types";

const emptyMetrics: DashboardMetrics = {
  totalContent: 0,
  publishedSermons: 0,
  publishedEvents: 0,
  ministries: 0,
  unreadContacts: 0,
  newPrayerRequests: 0,
};

export default function AdminOverview() {
  const [metrics, setMetrics] = useState(emptyMetrics);
  const [activity, setActivity] = useState<AuditEntry[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.getMetrics(), api.listAudit()])
      .then(([nextMetrics, nextActivity]) => {
        setMetrics(nextMetrics as DashboardMetrics);
        setActivity((nextActivity as AuditEntry[]).slice(0, 5));
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Dashboard data is unavailable."));
  }, []);

  const cards = [
    ["Published sermons", metrics.publishedSermons, "/admin/content/sermons"],
    ["Published events", metrics.publishedEvents, "/admin/content/events"],
    ["Ministries", metrics.ministries, "/admin/content/ministries"],
    ["Unread messages", metrics.unreadContacts, "/admin/inbox/contact"],
    ["New prayer requests", metrics.newPrayerRequests, "/admin/inbox/prayer"],
    ["Managed records", metrics.totalContent, "/admin/content/history"],
  ] as const;

  return (
    <main>
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8">
        <div>
          <p className="admin-eyebrow">Overview</p>
          <h1 className="admin-title">Ministry at a glance</h1>
          <p className="admin-subtitle">Review website content and respond to new communication.</p>
        </div>
        <Link to="/admin/content/sermons" className="admin-primary-action">Add a sermon</Link>
      </div>

      {error && <div className="admin-error mb-6">{error}</div>}

      <section className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4 mb-8" aria-label="Website summary">
        {cards.map(([label, value, to]) => (
          <Link key={label} to={to} className="bg-white border border-gray-200 rounded-xl p-6 hover:border-church-red/30 hover:shadow-sm transition-all">
            <p className="text-sm text-church-medium-gray mb-4">{label}</p>
            <p className="font-serif text-4xl font-semibold">{value}</p>
          </Link>
        ))}
      </section>

      <div className="grid xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 admin-panel">
          <div className="admin-panel-heading">
            <div><h2 className="font-serif text-2xl font-semibold">Recent activity</h2><p className="text-sm text-church-medium-gray">Administrative changes without sensitive content.</p></div>
            <Link to="/admin/audit" className="text-sm text-church-red">View audit log</Link>
          </div>
          {activity.length ? (
            <div className="divide-y divide-gray-100">
              {activity.map((item) => (
                <div key={item.id} className="py-4 flex gap-4 justify-between">
                  <div><p className="text-sm font-medium">{item.summary}</p><p className="text-xs text-church-medium-gray mt-1">{item.actor} · {item.entityType}</p></div>
                  <time className="text-xs text-church-medium-gray whitespace-nowrap">{new Date(item.createdAt).toLocaleDateString()}</time>
                </div>
              ))}
            </div>
          ) : <p className="admin-empty">No administrative activity yet.</p>}
        </section>
        <aside className="admin-panel">
          <h2 className="font-serif text-2xl font-semibold mb-5">Quick actions</h2>
          <div className="space-y-2">
            <Link className="admin-quick-link" to="/admin/content/events">Manage events <span>View</span></Link>
            <Link className="admin-quick-link" to="/admin/inbox/contact">Review messages <span>Open</span></Link>
            <Link className="admin-quick-link" to="/admin/content/community">Community gallery <span>Edit</span></Link>
            <Link className="admin-quick-link" to="/admin/users">Account safeguards <span>Review</span></Link>
          </div>
        </aside>
      </div>
    </main>
  );
}
