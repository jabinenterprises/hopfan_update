import { useEffect, useState } from "react";
import { api, isMockApi } from "../api/client";
import type { AuditEntry } from "../api/types";
import Button from "../components/ui/Button";
import { FormGroup, FormLabel, TextInput } from "../components/ui/FormControls";
import { ADMIN_AUTH_ENABLED, useAdminSession } from "./AdminSession";

export function MediaLibrary() {
  return (
    <ResourcePage eyebrow="Asset management" title="Media library" description="Reuse approved images without breaking existing gallery references.">
      <div className="admin-empty">
        <p className="font-medium text-church-dark mb-2">Existing assets remain safely referenced</p>
        <p>Ten history photographs and eight community photographs are registered by the development fixtures.</p>
        <p className="mt-2">Secure upload, server-side file validation, and object storage require the backend integration described in <code>docs/backend-readiness.md</code>.</p>
      </div>
    </ResourcePage>
  );
}

export function SiteSettings() {
  const { user } = useAdminSession();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!currentPassword) {
      setError("Please enter your current password.");
      return;
    }

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }

    if (currentPassword === newPassword) {
      setError("New password cannot be the same as your current password.");
      return;
    }

    setSubmitting(true);
    try {
      if (isMockApi) {
        setSuccess("Password updated successfully in development mock mode.");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        return;
      }

      const res = await api.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      setSuccess(res.message || "Password updated successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      setError(err?.message || "Failed to update password. Please check your current password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ResourcePage
      eyebrow="Account & settings"
      title="Administrator Settings"
      description="Manage your administrator credentials and review system preferences."
    >
      <div className="grid lg:grid-cols-2 gap-8 mb-8">
        {/* Administrator Profile Card */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
            <div className="w-12 h-12 rounded-full bg-church-red/10 text-church-red flex items-center justify-center font-serif text-xl font-bold">
              {(user?.displayName || "A").charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="font-semibold text-church-dark text-lg">{user?.displayName || "Administrator"}</h2>
              <p className="text-xs text-church-medium-gray">{user?.email || "Open access (no sign-in required)"}</p>
            </div>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-1 border-b border-gray-50">
              <span className="text-church-medium-gray text-xs">Role</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                Administrator
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-gray-50">
              <span className="text-church-medium-gray text-xs">Account Status</span>
              <span className="text-xs font-medium text-emerald-700">Active</span>
            </div>
            <div className="flex justify-between py-1 border-b border-gray-50">
              <span className="text-church-medium-gray text-xs">Authentication</span>
              <span className="text-xs text-church-medium-gray">
                {ADMIN_AUTH_ENABLED ? "Required (MySQL / Bcrypt Hashes)" : "Disabled (Open Access)"}
              </span>
            </div>
          </div>

          <div className="p-3.5 bg-gray-50 rounded-lg text-xs text-church-medium-gray leading-relaxed">
            As an administrator, you have permission to manage sermon videos, generate thumbnails, edit ministries and events, and review contact submissions.
          </div>
        </div>

        {/* Change Password Card */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100">
            <div>
              <h2 className="font-serif text-xl font-semibold text-church-dark">Change Password</h2>
              <p className="text-xs text-church-medium-gray">Update your administrator account password</p>
            </div>
            {(ADMIN_AUTH_ENABLED || user) && (
              <button
                type="button"
                onClick={() => setShowPasswords(!showPasswords)}
                className="text-xs text-church-medium-gray hover:text-church-dark transition-colors"
              >
                {showPasswords ? "Hide" : "Show"} passwords
              </button>
            )}
          </div>

          {!ADMIN_AUTH_ENABLED && !user ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
              <p className="font-semibold mb-1.5">Admin login is currently disabled</p>
              <p className="text-xs leading-relaxed text-amber-900">
                The admin portal is accessible without signing in, so there is no authenticated account password to update here. Re-enable authentication in <code>src/admin/AdminSession.tsx</code> and <code>server/routes/admin.ts</code> to restore password management.
              </p>
            </div>
          ) : (
            <form onSubmit={handleChangePassword} className="space-y-4">
              {success && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800" role="status">
                  {success}
                </div>
              )}
              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700" role="alert">
                  {error}
                </div>
              )}

              <FormGroup>
                <FormLabel htmlFor="current-password" required>Current Password</FormLabel>
                <TextInput
                  id="current-password"
                  type={showPasswords ? "text" : "password"}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                />
              </FormGroup>

              <FormGroup>
                <FormLabel htmlFor="new-password" required>New Password</FormLabel>
                <TextInput
                  id="new-password"
                  type={showPasswords ? "text" : "password"}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                />
              </FormGroup>

              <FormGroup>
                <FormLabel htmlFor="confirm-new-password" required>Confirm New Password</FormLabel>
                <TextInput
                  id="confirm-new-password"
                  type={showPasswords ? "text" : "password"}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                />
              </FormGroup>

              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? "Updating password..." : "Update password"}
              </Button>
            </form>
          )}
        </div>
      </div>

      {/* <div className="mt-8 pt-6 border-t border-gray-200">
        <h3 className="font-serif text-lg font-semibold text-church-dark mb-4">Website Content Areas</h3>
        <div className="grid md:grid-cols-2 gap-4">
          {["Homepage content", "Contact details", "Weekly service schedule", "Giving information"].map((item) => (
            <div key={item} className="border border-gray-200 rounded-lg p-5 bg-white">
              <p className="font-medium text-church-dark">{item}</p>
              <p className="text-sm text-church-medium-gray mt-2">
                Preserved and managed according to the approved HOPFAN PRD.
              </p>
            </div>
          ))}
        </div>
      </div> */}
    </ResourcePage>
  );
}

export function UserManagement() {
  return (
    <ResourcePage eyebrow="Access control" title="User management" description="Accounts, roles, activation, and last activity belong to the secure server boundary.">
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
        <p className="font-semibold mb-2">{isMockApi ? "Unavailable in development mock mode" : "Awaiting server response"}</p>
        <p className="text-sm leading-relaxed">The browser does not simulate role assignment because client-only authorization would be misleading. A real API must enforce admin roles, prevent removal of the last active administrator, and record role changes in the audit log.</p>
      </div>
    </ResourcePage>
  );
}

export function AuditLog() {
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { api.listAudit().then((value) => setItems(value as AuditEntry[])).catch((reason) => setError(reason instanceof Error ? reason.message : "Audit data is unavailable.")); }, []);
  return (
    <ResourcePage eyebrow="Governance" title="Audit log" description="A minimal record of content and submission changes.">
      {error && <div className="admin-error mb-5">{error}</div>}
      <div className="divide-y divide-gray-100">
        {items.map((item) => (
          <div key={item.id} className="py-4 grid md:grid-cols-[1fr_12rem] gap-2">
            <div><p className="font-medium">{item.summary}</p><p className="text-sm text-church-medium-gray mt-1">{item.actor} · {item.action} · {item.entityType} / {item.entityId}</p></div>
            <time className="text-sm text-church-medium-gray md:text-right">{new Date(item.createdAt).toLocaleString()}</time>
          </div>
        ))}
      </div>
    </ResourcePage>
  );
}

function ResourcePage({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <main>
      <div className="mb-8"><p className="admin-eyebrow">{eyebrow}</p><h1 className="admin-title">{title}</h1><p className="admin-subtitle">{description}</p></div>
      <section className="admin-panel">{children}</section>
    </main>
  );
}
