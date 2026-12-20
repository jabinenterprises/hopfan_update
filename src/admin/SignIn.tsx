import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router";
import Button from "../components/ui/Button";
import { FormGroup, FormLabel, TextInput } from "../components/ui/FormControls";
import { isMockApi } from "../api/client";
import { ADMIN_AUTH_ENABLED, useAdminSession } from "./AdminSession";

const logoImg = "/images/hopfan-logo.jpeg";

export default function SignIn() {
  const { signedIn, isAdmin, loading, enterDemo, login } = useAdminSession();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const successMessage = (location.state as { message?: string })?.message;

  if (!ADMIN_AUTH_ENABLED) {
    return <Navigate to="/admin" replace />;
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-church-off-white flex items-center justify-center">
        <div className="w-8 h-8 border-3 border-church-red border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  if (signedIn) {
    return <Navigate to={isAdmin ? "/admin" : "/"} replace />;
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed. Please check your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-church-off-white grid lg:grid-cols-2">
      <section className="hidden lg:flex bg-church-dark text-white p-16 flex-col justify-between">
        <a href="/" className="flex items-center gap-3 w-fit">
          {/* <span className="w-11 h-11 rounded bg-church-red grid place-items-center font-serif font-bold">H</span> */}
          <img src={logoImg} alt="HOFPAN Logo" className="w-11 h-11 rounded grid place-items-center" />
          <span>
            <strong className="block font-serif">HOPFAN</strong>
            <span className="block text-xs uppercase tracking-widest text-white/50">The Lord Is Here</span>
          </span>
        </a>
        <div className="max-w-lg">
          <p className="text-church-red text-xs uppercase tracking-[0.25em] mb-5">Church administration</p>
          <h1 className="font-serif text-5xl font-semibold leading-tight mb-6">Serve the ministry with clarity and care.</h1>
          <p className="text-white/60 leading-relaxed">
            Manage approved website content, review messages, and keep the public site current from one focused workspace.
          </p>
        </div>
        <p className="text-xs text-white/30">House of Prayer for All Nations — Mtwapa, Mombasa</p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <a href="/" className="lg:hidden inline-flex items-center gap-3 mb-12 text-church-dark">
            <span className="w-10 h-10 rounded bg-church-red text-white grid place-items-center font-serif font-bold">H</span>
            <strong className="font-serif">HOFPAN</strong>
          </a>
          <p className="text-church-red text-xs uppercase tracking-[0.25em] mb-3">Admin portal</p>
          <h2 className="font-serif text-4xl font-semibold text-church-dark mb-3">Welcome back</h2>
          <p className="text-church-medium-gray mb-8">Sign in to manage church website content and submissions.</p>

          {isMockApi ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 mb-6">
              <p className="font-semibold text-amber-950 mb-2">Development preview only</p>
              <p className="text-sm leading-relaxed text-amber-900 mb-5">
                This Vite project has no server authentication runtime. Demo access is temporary, resets on refresh, and must not be used as production security.
              </p>
              <Button onClick={enterDemo} className="w-full">Enter development dashboard</Button>
            </div>
          ) : (
            <form className="space-y-5" onSubmit={handleSubmit}>
              {successMessage && (
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800" role="status">
                  {successMessage}
                </div>
              )}
              {error && (
                <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700" role="alert">
                  {error}
                </div>
              )}
              <FormGroup>
                <FormLabel htmlFor="admin-email" required>Email address</FormLabel>
                <TextInput
                  id="admin-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </FormGroup>
              <FormGroup>
                <div className="flex justify-between items-center mb-1">
                  <FormLabel htmlFor="admin-password" required className="!mb-0">Password</FormLabel>
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-xs text-church-medium-gray hover:text-church-dark transition-colors"
                  >
                    {showPassword ? "Hide password" : "Show password"}
                  </button>
                </div>
                <TextInput
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </FormGroup>
              <Button type="submit" disabled={submitting || loading} className="w-full">
                {submitting ? "Signing in..." : "Sign in securely"}
              </Button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-gray-200 text-center text-sm text-church-medium-gray">
            Don't have an account?{" "}
            <Link to="/admin/sign-up" className="font-semibold text-church-red hover:underline">
              Sign Up
            </Link>
          </div>

          <a href="/" className="inline-block mt-6 text-sm text-church-medium-gray hover:text-church-red">
            Return to public website
          </a>
        </div>
      </section>
    </main>
  );
}
