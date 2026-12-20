import { useState } from "react";
import { Link, useNavigate } from "react-router";
import Button from "../components/ui/Button";
import { FormGroup, FormLabel, TextInput } from "../components/ui/FormControls";
import { api, isMockApi } from "../api/client";
import { useAdminSession } from "./AdminSession";

const logoImg = "/images/hopfan-logo.jpeg";

export default function SignUp() {
  const { signedIn, isAdmin } = useAdminSession();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  if (signedIn) {
    navigate(isAdmin ? "/admin" : "/", { replace: true });
    return null;
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!displayName.trim()) {
      setError("Please enter your full name.");
      return;
    }

    if (!email.trim()) {
      setError("Please enter a valid email address.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match. Please re-enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      if (isMockApi) {
        setSuccess("Account created successfully! Redirecting to sign in...");
        setTimeout(() => {
          navigate("/admin/sign-in", {
            state: { message: "Account created successfully! Please sign in with your credentials." },
          });
        }, 1200);
        return;
      }

      await api.register({
        displayName: displayName.trim(),
        email: email.trim().toLowerCase(),
        password,
        confirmPassword,
      });

      setSuccess("Account created successfully! Redirecting to sign in...");
      setTimeout(() => {
        navigate("/admin/sign-in", {
          state: { message: "Account created successfully! Please sign in with your credentials." },
        });
      }, 1500);
    } catch (err: any) {
      setError(err?.message || "Registration failed. Please check your details and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-church-off-white grid lg:grid-cols-2">
      {/* Left Brand Panel */}
      <section className="hidden lg:flex bg-church-dark text-white p-16 flex-col justify-between">
        <a href="/" className="flex items-center gap-3 w-fit">
          <img src={logoImg} alt="HOFPAN Logo" className="w-11 h-11 rounded grid place-items-center" />
          <span>
            <strong className="block font-serif">HOPFAN</strong>
            <span className="block text-xs uppercase tracking-widest text-white/50">
              The Lord Is Here
            </span>
          </span>
        </a>
        <div className="max-w-lg">
          <p className="text-church-red text-xs uppercase tracking-[0.25em] mb-5">
            Church fellowship & community
          </p>
          <h1 className="font-serif text-5xl font-semibold leading-tight mb-6">
            Join the House of Prayer for All Nations.
          </h1>
          <p className="text-white/60 leading-relaxed">
            Register to join our church family. Stay connected with messages, ministries, events, and prayer fellowship.
          </p>
        </div>
        <p className="text-xs text-white/30">
          House of Prayer for All Nations — Mtwapa, Mombasa
        </p>
      </section>

      {/* Right Registration Form */}
      <section className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <a href="/" className="lg:hidden inline-flex items-center gap-3 mb-10 text-church-dark">
            <span className="w-10 h-10 rounded bg-church-red text-white grid place-items-center font-serif font-bold">
              H
            </span>
            <strong className="font-serif">HOFPAN</strong>
          </a>

          <p className="text-church-red text-xs uppercase tracking-[0.25em] mb-3">
            Public Registration
          </p>
          <h2 className="font-serif text-4xl font-semibold text-church-dark mb-3">
            Create an account
          </h2>
          <p className="text-church-medium-gray mb-8 text-sm">
            Sign up to join our church community and access member resources.
          </p>

          <form className="space-y-4" onSubmit={handleSubmit}>
            {success && (
              <div
                className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800"
                role="status"
              >
                {success}
              </div>
            )}
            {error && (
              <div
                className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
                role="alert"
              >
                {error}
              </div>
            )}

            <FormGroup>
              <FormLabel htmlFor="signup-name" required>
                Full name
              </FormLabel>
              <TextInput
                id="signup-name"
                type="text"
                autoComplete="name"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Grace Wanjiku"
              />
            </FormGroup>

            <FormGroup>
              <FormLabel htmlFor="signup-email" required>
                Email address
              </FormLabel>
              <TextInput
                id="signup-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </FormGroup>

            <FormGroup>
              <div className="flex justify-between items-center mb-1">
                <FormLabel htmlFor="signup-password" required className="!mb-0">
                  Password
                </FormLabel>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-xs text-church-medium-gray hover:text-church-dark transition-colors"
                >
                  {showPassword ? "Hide password" : "Show password"}
                </button>
              </div>
              <TextInput
                id="signup-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </FormGroup>

            <FormGroup>
              <FormLabel htmlFor="signup-confirm-password" required>
                Confirm password
              </FormLabel>
              <TextInput
                id="signup-confirm-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
              />
            </FormGroup>

            <Button
              type="submit"
              disabled={submitting}
              className="w-full mt-2"
            >
              {submitting ? "Creating account..." : "Sign Up"}
            </Button>
          </form>

          <div className="mt-6 pt-5 border-t border-gray-200 text-center text-sm text-church-medium-gray">
            Already have an account?{" "}
            <Link
              to="/admin/sign-in"
              className="font-semibold text-church-red hover:underline"
            >
              Sign In
            </Link>
          </div>

          <a
            href="/"
            className="inline-block mt-6 text-sm text-church-medium-gray hover:text-church-red"
          >
            Return to public website
          </a>
        </div>
      </section>
    </main>
  );
}
