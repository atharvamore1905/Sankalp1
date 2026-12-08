import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  UserCircle,
  GraduationCap,
  MapPin,
  Briefcase,
  Save,
  Sparkles,
  LogOut,
  Plus,
  X,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../context/AuthContext";
import { API } from "../lib/api";
import { formatApiError } from "../lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader, StatusBadge, LoadingState, GuestBanner } from "@/components/ds";

const Profile = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [skillInput, setSkillInput] = useState("");

  const [form, setForm] = useState({
    name: user?.name || "",
    headline: "",
    location: "",
    target_domain: "",
    skills: [],
    preferred_roles_text: "",
    education: {
      degree: "",
      institution: "",
      graduation_year: "",
      gpa: "",
      marks_12th: "",
      marks_10th: "",
      backlogs: "0",
    },
  });

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      setLoading(true);
      try {
        const res = await axios.get(`${API}/samarthya/profile`, { withCredentials: true });
        if (!active) return;
        const p = res.data?.profile || {};
        setForm({
          name: p.name || user?.name || "",
          headline: p.headline || "",
          location: p.location || "",
          target_domain: p.target_domain || "",
          skills: Array.isArray(p.skills) ? p.skills : [],
          preferred_roles_text: Array.isArray(p.preferred_roles)
            ? p.preferred_roles.join(", ")
            : "",
          education: {
            degree: p.education?.degree || "",
            institution: p.education?.institution || "",
            graduation_year: p.education?.graduation_year ? String(p.education.graduation_year) : "",
            gpa: p.education?.gpa !== undefined && p.education?.gpa !== null ? String(p.education.gpa) : "",
            marks_12th:
              p.education?.marks_12th !== undefined && p.education?.marks_12th !== null
                ? String(p.education.marks_12th)
                : "",
            marks_10th:
              p.education?.marks_10th !== undefined && p.education?.marks_10th !== null
                ? String(p.education.marks_10th)
                : "",
            backlogs:
              p.education?.backlogs !== undefined && p.education?.backlogs !== null
                ? String(p.education.backlogs)
                : "0",
          },
        });
      } catch (err) {
        toast.error(formatApiError(err, "Unable to load profile details."));
      } finally {
        if (active) setLoading(false);
      }
    };
    loadProfile();
    return () => {
      active = false;
    };
  }, [user]);

  const addSkill = () => {
    const clean = skillInput.trim();
    if (!clean) return;
    if (!form.skills.includes(clean)) {
      setForm((prev) => ({ ...prev, skills: [...prev.skills, clean] }));
    }
    setSkillInput("");
  };

  const removeSkill = (skillToRemove) => {
    setForm((prev) => ({
      ...prev,
      skills: prev.skills.filter((s) => s !== skillToRemove),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const edu = {};
      if (form.education.degree.trim()) edu.degree = form.education.degree.trim();
      if (form.education.institution.trim()) edu.institution = form.education.institution.trim();
      if (form.education.graduation_year) edu.graduation_year = parseInt(form.education.graduation_year, 10);
      if (form.education.gpa !== "") edu.gpa = parseFloat(form.education.gpa);
      if (form.education.marks_12th !== "") edu.marks_12th = parseFloat(form.education.marks_12th);
      if (form.education.marks_10th !== "") edu.marks_10th = parseFloat(form.education.marks_10th);
      if (form.education.backlogs !== "") edu.backlogs = parseInt(form.education.backlogs, 10);

      const preferredRoles = form.preferred_roles_text
        .split(",")
        .map((r) => r.trim())
        .filter(Boolean);

      const payload = {
        name: form.name.trim() || user?.name || "Student Profile",
        headline: form.headline.trim() || undefined,
        location: form.location.trim() || undefined,
        target_domain: form.target_domain.trim() || undefined,
        skills: form.skills,
        preferred_roles: preferredRoles,
        ...(Object.keys(edu).length > 0 ? { education: edu } : {}),
      };

      const res = await axios.post(`${API}/samarthya/profile`, payload, {
        withCredentials: true,
      });
      toast.success(res.data?.message || "Profile saved successfully.");
    } catch (err) {
      toast.error(formatApiError(err, "Failed to update profile."));
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <div className="space-y-6" data-testid="profile-page">
      <PageHeader
        eyebrow="Account & Career Profile"
        title="Profile & Settings"
        subtitle="Manage your career direction, academic background, and skills used across Samarthya and Margadarshak."
        icon={UserCircle}
        actions={
          <StatusBadge variant={user?.is_guest ? "gold" : "green"}>
            {user?.is_guest ? "Guest Session" : "Registered Account"}
          </StatusBadge>
        }
      />

      {user?.is_guest && (
        <GuestBanner
          title="Temporary Guest Profile"
          description="Updates you make here persist in your active guest session. Create a free account to keep your profile permanently."
          onSignup={() => navigate("/signup")}
        />
      )}

      {loading ? (
        <LoadingState cards={2} columns={2} label="Loading profile" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Account Summary */}
          <aside className="space-y-6 lg:col-span-4">
            <div className="surface-card p-6 space-y-5">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0D7377] font-display text-lg font-bold text-white">
                  {(user?.name || "U").slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-lg font-bold text-[#021227]">
                    {user?.name || "Student"}
                  </h2>
                  <p className="truncate text-xs text-[#667477]">
                    {user?.email || "Active session"}
                  </p>
                </div>
              </div>

              <dl className="space-y-3 border-t border-[#E1E5E2] pt-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#667477]">Session Type</dt>
                  <dd className="font-semibold text-[#021227]">
                    {user?.is_guest ? "Guest Demo" : "Standard"}
                  </dd>
                </div>
                {user?.phone_no && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#667477]">Phone</dt>
                    <dd className="font-medium text-[#021227]">{user.phone_no}</dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#667477]">Saved Skills</dt>
                  <dd className="font-semibold text-[#0D7377] tabular-nums">
                    {form.skills.length}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2 border-t border-[#E1E5E2] pt-4">
                {user?.is_guest && (
                  <Button
                    type="button"
                    onClick={() => navigate("/signup")}
                    className="w-full bg-[#0D7377] text-white hover:bg-[#0A5C60]"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Upgrade to Full Account
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleLogout}
                  className="w-full border-[#F0C1BF] text-[#A22C28] hover:bg-[#FCECEB]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign Out
                </Button>
              </div>
            </div>
          </aside>

          {/* Right: Editable Career Profile Form */}
          <form onSubmit={handleSave} className="space-y-6 lg:col-span-8">
            <div className="surface-card p-6 space-y-5">
              <div className="flex items-center gap-2 border-b border-[#E1E5E2] pb-3">
                <Briefcase className="h-5 w-5 text-[#0D7377]" aria-hidden="true" />
                <h2 className="font-display text-xl font-bold text-[#021227]">
                  Career Direction &amp; Identity
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="profile-name">Display Name</Label>
                  <Input
                    id="profile-name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Your name"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="profile-location">Location</Label>
                  <div className="relative">
                    <MapPin
                      className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#667477]"
                      aria-hidden="true"
                    />
                    <Input
                      id="profile-location"
                      value={form.location}
                      onChange={(e) => setForm({ ...form, location: e.target.value })}
                      placeholder="e.g. Pune, Maharashtra"
                      className="pl-9"
                    />
                  </div>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="profile-headline">Headline</Label>
                  <Input
                    id="profile-headline"
                    value={form.headline}
                    onChange={(e) => setForm({ ...form, headline: e.target.value })}
                    placeholder="e.g. Final Year B.Tech Student & Aspiring Data Analyst"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="profile-domain">Target Career Domain</Label>
                  <Input
                    id="profile-domain"
                    value={form.target_domain}
                    onChange={(e) => setForm({ ...form, target_domain: e.target.value })}
                    placeholder="e.g. Data Science / Analytics"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="profile-roles">Preferred Roles (comma separated)</Label>
                  <Input
                    id="profile-roles"
                    value={form.preferred_roles_text}
                    onChange={(e) => setForm({ ...form, preferred_roles_text: e.target.value })}
                    placeholder="Data Analyst, Full-Stack Developer"
                  />
                </div>
              </div>
            </div>

            {/* Education Details */}
            <div className="surface-card p-6 space-y-5">
              <div className="flex items-center gap-2 border-b border-[#E1E5E2] pb-3">
                <GraduationCap className="h-5 w-5 text-[#0D7377]" aria-hidden="true" />
                <h2 className="font-display text-xl font-bold text-[#021227]">
                  Academic Details
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edu-degree">Degree / Program</Label>
                  <Input
                    id="edu-degree"
                    value={form.education.degree}
                    onChange={(e) =>
                      setForm({ ...form, education: { ...form.education, degree: e.target.value } })
                    }
                    placeholder="e.g. B.Tech in Computer Engineering"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edu-institution">Institution</Label>
                  <Input
                    id="edu-institution"
                    value={form.education.institution}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        education: { ...form.education, institution: e.target.value },
                      })
                    }
                    placeholder="College or University"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edu-gpa">GPA / CGPA (0 - 10)</Label>
                  <Input
                    id="edu-gpa"
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    value={form.education.gpa}
                    onChange={(e) =>
                      setForm({ ...form, education: { ...form.education, gpa: e.target.value } })
                    }
                    placeholder="8.2"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edu-grad-year">Graduation Year</Label>
                  <Input
                    id="edu-grad-year"
                    type="number"
                    min="1990"
                    max="2040"
                    value={form.education.graduation_year}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        education: { ...form.education, graduation_year: e.target.value },
                      })
                    }
                    placeholder="2027"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edu-10th">10th Marks (%)</Label>
                  <Input
                    id="edu-10th"
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={form.education.marks_10th}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        education: { ...form.education, marks_10th: e.target.value },
                      })
                    }
                    placeholder="88"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edu-12th">12th Marks (%)</Label>
                  <Input
                    id="edu-12th"
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={form.education.marks_12th}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        education: { ...form.education, marks_12th: e.target.value },
                      })
                    }
                    placeholder="84"
                  />
                </div>
              </div>
            </div>

            {/* Skills */}
            <div className="surface-card p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-[#E1E5E2] pb-3">
                <CheckCircle2 className="h-5 w-5 text-[#0D7377]" aria-hidden="true" />
                <h2 className="font-display text-xl font-bold text-[#021227]">
                  Core Skills
                </h2>
              </div>

              <div className="flex gap-2">
                <Input
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSkill();
                    }
                  }}
                  placeholder="Add a skill (e.g. Python, SQL, React)"
                  aria-label="Add skill"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={addSkill}
                  className="border-[#021227] text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                {form.skills.length === 0 ? (
                  <p className="text-sm text-[#667477]">No skills saved yet.</p>
                ) : (
                  form.skills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#B7D3CE] bg-[#DCE9E6] px-3 py-1 text-xs font-semibold text-[#0D7377]"
                    >
                      <span>{skill}</span>
                      <button
                        type="button"
                        onClick={() => removeSkill(skill)}
                        aria-label={`Remove ${skill}`}
                        className="rounded-full p-0.5 hover:bg-[#0D7377]/15"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={saving}
                className="bg-[#0D7377] px-6 text-white hover:bg-[#0A5C60]"
                data-testid="btn-save-profile"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{saving ? "Saving..." : "Save Profile"}</span>
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default Profile;
