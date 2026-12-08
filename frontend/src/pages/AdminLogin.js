import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAdminAuth } from "../context/AdminAuthContext";
import { Shield, Mail, Lock, AlertCircle, ArrowLeft } from "lucide-react";
import { formatApiError } from "../lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BrandMark } from "@/components/ds";

const AdminLogin = () => {
  const navigate = useNavigate();
  const { adminLogin } = useAdminAuth();
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await adminLogin(formData.email, formData.password);
      navigate("/admin-dashboard");
    } catch (err) {
      setError(formatApiError(err, "Invalid admin credentials"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-[#F5F2EA] px-4 py-12"
      data-testid="admin-login-page"
    >
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <BrandMark size="lg" />
          </div>
          <h1 className="pt-2 font-display text-3xl font-bold text-[#021227]">
            Administrator Portal
          </h1>
          <p className="text-sm text-[#667477]">Authorized personnel only</p>
        </div>

        <div className="surface-card border-t-[3px] border-t-[#0D7377] p-6 sm:p-7">
          <div className="mb-5 flex items-center gap-3 rounded-xl border border-[#B7D3CE] bg-[#DCE9E6]/65 px-4 py-3 text-xs font-medium text-[#021227]">
            <Shield className="h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
            <span>Protected catalog &amp; data pipeline control center.</span>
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
              <Label htmlFor="email">Admin Email</Label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#667477]"
                  aria-hidden="true"
                />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="admin@sankalp.ai"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                  className="pl-9"
                  data-testid="input-admin-email"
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
                  data-testid="input-admin-password"
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full h-11 bg-[#0D7377] text-white hover:bg-[#0A5C60]"
              data-testid="btn-admin-login"
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              <span>{loading ? "Signing In..." : "Admin Login"}</span>
            </Button>

            <div className="pt-2 text-center">
              <Link
                to="/"
                data-testid="link-home"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0D7377] hover:underline"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back to Home</span>
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
