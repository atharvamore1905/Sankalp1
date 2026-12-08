import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { UserPlus, Mail, Lock, User, Phone, AlertCircle } from "lucide-react";
import { formatApiError } from "../lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandMark } from "@/components/ds";

const Signup = () => {
  const navigate = useNavigate();
  const { signup } = useAuth();
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone_no: "",
    password: "",
    confirm_password: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const validateForm = () => {
    if (formData.name.trim().length < 2 || formData.name.trim().length > 100) {
      setError("Full name must be between 2 and 100 characters");
      return false;
    }
    if (formData.password !== formData.confirm_password) {
      setError("Passwords do not match");
      return false;
    }
    if (formData.password.length < 8 || formData.password.length > 72) {
      setError("Password must be between 8 and 72 characters");
      return false;
    }
    if (!/[A-Za-z]/.test(formData.password) || !/[0-9]/.test(formData.password)) {
      setError("Password must contain at least one letter and one number");
      return false;
    }
    if (!formData.phone_no.match(/^[0-9+\-\s]{7,20}$/)) {
      setError("Phone number must be 7 to 20 digits");
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!validateForm()) return;

    setLoading(true);
    try {
      await signup(
        formData.name,
        formData.email,
        formData.phone_no,
        formData.password,
        formData.confirm_password
      );
      navigate("/dashboard");
    } catch (err) {
      setError(formatApiError(err, "Signup failed. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-[#F5F2EA] px-4 py-12"
      data-testid="signup-page"
    >
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <BrandMark size="lg" />
          </div>
          <h1 className="pt-2 font-display text-3xl font-bold text-[#021227]">
            Create your account
          </h1>
          <p className="text-sm text-[#667477]">
            Start building your personalized career roadmap and progress tracker.
          </p>
        </div>

        <div className="surface-card p-6 sm:p-7">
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
              <Label htmlFor="name">Full Name</Label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#667477]"
                  aria-hidden="true"
                />
                <Input
                  id="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Aarav Sharma"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                  className="pl-9"
                  data-testid="input-name"
                />
              </div>
            </div>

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
              <Label htmlFor="phone">Phone Number</Label>
              <div className="relative">
                <Phone
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#667477]"
                  aria-hidden="true"
                />
                <Input
                  id="phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+91 98765 43210"
                  value={formData.phone_no}
                  onChange={(e) => setFormData({ ...formData, phone_no: e.target.value })}
                  required
                  className="pl-9"
                  data-testid="input-phone"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <span id="signup-pwd-hint" className="block text-xs text-[#667477]">
                At least 8 characters, including one letter and one number.
              </span>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#667477]"
                  aria-hidden="true"
                />
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  aria-describedby="signup-pwd-hint"
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required
                  className="pl-9"
                  data-testid="input-password"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirm_password">Confirm Password</Label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#667477]"
                  aria-hidden="true"
                />
                <Input
                  id="confirm_password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={formData.confirm_password}
                  onChange={(e) =>
                    setFormData({ ...formData, confirm_password: e.target.value })
                  }
                  required
                  className="pl-9"
                  data-testid="input-confirm-password"
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full h-11 bg-[#0D7377] text-white hover:bg-[#0A5C60]"
              data-testid="btn-signup"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{loading ? "Creating Account..." : "Sign Up"}</span>
            </Button>

            <div className="pt-2 text-center text-sm text-[#667477]">
              <span>Already have an account? </span>
              <Link
                to="/signin"
                data-testid="link-signin"
                className="font-semibold text-[#0D7377] hover:underline"
              >
                Sign In
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Signup;
