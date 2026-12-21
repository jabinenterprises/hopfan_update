import { useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router";
import { isMockApi } from "../api/client";
import Button from "../components/ui/Button";
import { ADMIN_AUTH_ENABLED, useAdminSession } from "./AdminSession";

const navigation = [
  { label: "Overview", to: "/admin" },
  { label: "Sermons", to: "/admin/content/sermons" },
  { label: "Ministries", to: "/admin/content/ministries" },
  { label: "Events", to: "/admin/content/events" },
  { label: "Leadership", to: "/admin/content/leadership" },
  { label: "Church History", to: "/admin/content/history" },
  { label: "Community Impact", to: "/admin/content/community" },
  { label: "Prayer Requests", to: "/admin/inbox/prayer" },
  { label: "Contact Messages", to: "/admin/inbox/contact" },
  // { label: "Account & Settings", to: "/admin/settings" },
  { label: "Audit Log", to: "/admin/audit" },
];

const logoImg = "/images/hopfan-logo.jpeg";

export default function AdminLayout() {
  const { signedIn, isAdmin, user, loading, logout } = useAdminSession();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  if (ADMIN_AUTH_ENABLED && loading) {
    return (
      <div className="min-h-screen bg-[#0F172A] flex items-center justify-center">
        <div className="w-8 h-8 border-3 border-[#A82626] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (ADMIN_AUTH_ENABLED && !signedIn) return <Navigate to="/admin/sign-in" replace state={{ from: location.pathname }} />;

  // Member access restriction: enforce RBAC boundary on frontend when auth is enabled
  if (ADMIN_AUTH_ENABLED && !isAdmin) {
    return (
      <main className="min-h-screen bg-church-off-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 border border-gray-200 text-center">
          <div className="w-14 h-14 rounded-full bg-red-100 text-church-red flex items-center justify-center mx-auto mb-5 text-2xl font-serif font-bold">
            !
          </div>
          <p className="text-xs uppercase tracking-widest text-church-red font-semibold mb-2">Access Restricted</p>
          <h1 className="font-serif text-2xl font-bold text-church-dark mb-3">Administrator Privileges Required</h1>
          <p className="text-sm text-church-medium-gray leading-relaxed mb-6">
            Your account (<strong className="text-church-dark">{user?.email}</strong>) is currently registered with the{" "}
            <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-gray-100 text-gray-800 border border-gray-200">
              Member
            </span>{" "}
            role and does not have access to the church administration portal.
          </p>
          <div className="space-y-3">
            <Link
              to="/"
              className="block w-full py-2.5 px-4 rounded-lg bg-church-dark text-white text-sm font-medium hover:bg-black transition-colors"
            >
              Return to Public Website
            </Link>
            <Button variant="ghost" onClick={logout} className="w-full text-sm">
              Sign out / Switch account
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const active = (to: string) => to === "/admin" ? location.pathname === to : location.pathname.startsWith(to);

  return (
    <div className="min-h-screen bg-church-off-white text-church-dark">
      <aside className={`fixed inset-y-0 left-0 z-50 w-72 bg-church-dark text-white transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="h-20 px-6 flex items-center justify-between border-b border-white/10">
          <Link to="/admin" className="flex items-center gap-3" onClick={() => setOpen(false)}>
            {/* <span className="w-9 h-9 bg-church-red rounded grid place-items-center font-serif font-bold">H</span> */}
            <img src={logoImg} alt="HOFPAN Logo" className="w-9 h-9 rounded grid place-items-center" />
            <span>
              <strong className="font-serif block">HOPFAN</strong>
              <span className="text-[10px] uppercase tracking-widest text-white/40">Administration</span>
            </span>
          </Link>
          <button className="lg:hidden p-2 text-white/60" onClick={() => setOpen(false)} aria-label="Close navigation">Close</button>
        </div>
        <nav className="p-4 space-y-1 overflow-y-auto h-[calc(100vh-10rem)]" aria-label="Administration">
          {navigation.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className={`block rounded-lg px-4 py-2.5 text-sm transition-colors ${active(item.to) ? "bg-church-red text-white" : "text-white/60 hover:bg-white/5 hover:text-white"}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="absolute bottom-0 inset-x-0 p-4 border-t border-white/10">
          <Link to="/" className="block px-4 py-2 text-sm text-white/50 hover:text-white">View public website</Link>
        </div>
      </aside>

      {open && <button className="fixed inset-0 z-40 bg-black/50 lg:hidden" aria-label="Close navigation overlay" onClick={() => setOpen(false)} />}

      <div className="lg:pl-72">
        <header className="h-20 bg-white border-b border-gray-200 px-4 sm:px-8 flex items-center justify-between sticky top-0 z-30">
          <button onClick={() => setOpen(true)} className="lg:hidden p-2 border border-gray-200 rounded" aria-label="Open navigation">Menu</button>
          <div className="hidden sm:block">
            <p className="text-sm font-medium">Church website administration</p>
            <p className="text-xs text-church-medium-gray">Content, communication, and governance</p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/admin/settings"
              className="hidden sm:inline-flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-church-dark transition-colors"
              title="Account Settings"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>{user ? user.displayName || user.email : "Administrator"}</span>
            </Link>
            {!ADMIN_AUTH_ENABLED && (
              <span className="hidden md:inline-flex text-xs font-medium px-3 py-1.5 bg-amber-100 text-amber-900 rounded-full">
                Open access (login disabled)
              </span>
            )}
            {isMockApi && <span className="hidden sm:inline-flex text-xs font-medium px-3 py-1.5 bg-amber-100 text-amber-900 rounded-full">Sample data · memory only</span>}
            {ADMIN_AUTH_ENABLED ? (
              <Button size="sm" variant="ghost" onClick={logout}>Log out</Button>
            ) : (
              <Link to="/" className="text-xs font-medium text-church-medium-gray hover:text-church-dark px-2 py-1.5">
                Public site
              </Link>
            )}
          </div>
        </header>
        {isMockApi && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-8 py-2 text-xs text-amber-900">
            Development mock API: changes are shared across this tab but are not secure or persistent after refresh.
          </div>
        )}
        <div className="p-4 sm:p-8 lg:p-10">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
