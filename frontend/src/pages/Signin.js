import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  LogIn,
  Mail,
  Lock,
  AlertCircle,
  Sparkles,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { formatApiError } from "../lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandMark } from "@/components/ds";

const Signin = () => {
  const navigate = useNavigate();
  const { login, guestLogin } = useAuth();
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await login(formData.email, formData.password);
      navigate("/dashboard");
    } catch (err) {
      setError(formatApiError(err, "Login failed. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const handleGuestLogin = async () => {
    setError("");
    setGuestLoading(true);
    try {
      await guestLogin();
      navigate("/dashboard");
    } catch (err) {
      setError(
        formatApiError(err, "Unable to initialize guest session. Please try again.")
      );
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <div
      className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-[#F5F2EA] px-4 py-12"
      data-testid="signin-page"
    >
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <BrandMark size="lg" />
          </div>
          <h1 className="pt-2 font-display text-3xl font-bold text-[#021227]">
            Sign in to your account
          </h1>
          <p className="text-sm text-[#667477]">
            Continue your career roadmap, skill matching, and progress tracking.
          </p>
        </div>

        <div className="surface-card overflow-hidden p-6 sm:p-7 space-y-6">
          {/* Guest Demo Mode Option (Midnight Navy structural block + Primary Teal CTA) */}
          <div
            className="rounded-xl border border-[#0B203B] bg-[#021227] p-5 text-[#F5F2EA]"
            data-testid="guest-hero-box"
          >
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#0D7377]/60 bg-[#0D7377]/25 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#DCE9E6]">
              <Sparkles className="h-3 w-3 text-[#DCE9E6]" aria-hidden="true" />
              <span>Guest Mode</span>
            </div>
            <h2 className="mt-2.5 font-display text-lg font-bold text-white">
              Explore Instantly
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#CBD6E2]">
              Try all 6 modules and AI career counseling in an isolated session with zero registration.
            </p>
            <Button
              type="button"
              onClick={handleGuestLogin}
              disabled={guestLoading}
              className="mt-4 w-full bg-[#0D7377] font-semibold text-white hover:bg-[#149196]"
              data-testid="btn-guest-login"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{guestLoading ? "Launching Demo Mode..." : "Continue as Guest"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-[#E1E5E2]" />
            <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[#667477]">
              or sign in with account
            </span>
            <div className="flex-grow border-t border-[#E1E5E2]" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#F0C1BF] bg-[#FCECEB] px-3.5 py-3 text-sm text-[#A22C28]"
                data-testid="error-message"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email">Email Address</Label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#667477]"
                  aria-hidden="true"
                />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="your@email.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                  className="pl-9"
                  data-testid="input-email"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#667477]"
                  aria-hidden="true"
                />
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required
                  className="pl-9"
                  data-testid="input-password"
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full h-11 bg-[#0D7377] text-white hover:bg-[#0A5C60]"
              data-testid="btn-signin"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>{loading ? "Signing In..." : "Sign In"}</span>
            </Button>

            <div className="pt-2 text-center text-sm text-[#667477]">
              <span>Don&apos;t have an account? </span>
              <Link
                to="/signup"
                data-testid="link-signup"
                className="font-semibold text-[#0D7377] hover:underline"
              >
                Sign Up
              </Link>
            </div>

            <div className="border-t border-dashed border-[#E1E5E2] pt-3 text-center">
              <Link
                to="/admin-login"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#667477] hover:text-[#0D7377] hover:underline"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Administrator Portal</span>
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Signin;
