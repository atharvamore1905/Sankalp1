import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  Target,
  Plus,
  X,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Briefcase,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../context/AuthContext";
import { API } from "../lib/api";
import { formatApiError } from "../lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PageHeader,
  StatusBadge,
  EmptyState,
} from "@/components/ds";

const Samarthya = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [selectedSkills, setSelectedSkills] = useState([]);
  const [availableSkills, setAvailableSkills] = useState([]);
  const [newSkill, setNewSkill] = useState("");
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    fetchSkills();
    fetchProfile();
  }, [user]);

  const fetchSkills = async () => {
    try {
      const res = await axios.get(`${API}/jigyasa/skills`);
      setAvailableSkills(res.data.skills || []);
    } catch (error) {
      console.error("Error fetching skills:", error);
    }
  };

  const fetchProfile = async () => {
    try {
      const res = await axios.get(`${API}/samarthya/profile`, {
        withCredentials: true,
      });
      if (res.data?.profile) {
        setProfile(res.data.profile);
        if (res.data.profile.skills && res.data.profile.skills.length > 0) {
          setSelectedSkills((prev) =>
            prev.length === 0 ? res.data.profile.skills : prev
          );
        }
      }
    } catch (error) {
      // Non-fatal fallback
    }
  };

  const loadDemoSkills = () => {
    const demoSkills = profile?.skills || [
      "Python",
      "SQL",
      "Machine Learning",
      "Data Visualization",
      "Git",
    ];
    setSelectedSkills(demoSkills);
    toast.success(`Loaded ${demoSkills.length} sample skills.`);
  };

  const addSkill = (skill) => {
    const clean = (skill || "").trim();
    if (clean && !selectedSkills.includes(clean)) {
      setSelectedSkills((prev) => [...prev, clean]);
      setNewSkill("");
    }
  };

  const removeSkill = (skill) => {
    setSelectedSkills((prev) => prev.filter((s) => s !== skill));
  };

  const handleTrackGapInUnnati = async (match) => {
    if (!user || !match?.missing_skills?.length) return;
    const topGaps = (match.suggested_improvement_sequence || match.missing_skills).slice(0, 3);
    try {
      await axios.post(
        `${API}/unnati/${user.id}/add-goal`,
        {
          title: `Close ${match.job.job_title} Skill Gaps: ${topGaps.join(", ")}`,
          description: `Priority skill-gap goal from Samarthya (${match.match_percentage}% current compatibility). Focus sequence: ${topGaps.join(" -> ")}.`,
        },
        { withCredentials: true }
      );
      toast.success(`Added "${match.job.job_title}" gap milestone to Unnati!`);
    } catch (error) {
      toast.error(formatApiError(error, "Could not add milestone to Unnati."));
    }
  };

  const handleMatch = async () => {
    if (selectedSkills.length === 0) return;

    setLoading(true);
    try {
      const res = await axios.post(`${API}/samarthya/match`, selectedSkills, {
        withCredentials: true,
      });
      setMatches(res.data.matches || []);
    } catch (error) {
      toast.error(formatApiError(error, "Unable to match skills right now."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="samarthya-page">
      <PageHeader
        eyebrow="Samarthya • Skill Assessment"
        title="SAMARTHYA"
        subtitle="Assess your skill compatibility against real industry roles, highlight strengths, and uncover capability gaps."
        icon={Target}
      />

      {/* Guest Demo Profile Card */}
      {user?.is_guest && profile && (
        <div
          className="surface-card border-[#B7D3CE] bg-[#DCE9E6]/45 p-6"
          data-testid="demo-profile-banner"
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge variant="teal" icon={Sparkles}>
                  Guest Profile
                </StatusBadge>
                <StatusBadge variant="neutral">Guest Session</StatusBadge>
              </div>
              <h2 className="mt-2.5 font-display text-xl font-bold text-[#021227]">
                {profile.name}
              </h2>
              <p className="text-sm text-[#667477]">
                {profile.education?.degree} • {profile.education?.institution}
              </p>
            </div>

            <Button
              onClick={loadDemoSkills}
              variant="outline"
              className="border-[#0D7377] bg-white text-[#0D7377] hover:bg-[#DCE9E6]/60"
              data-testid="btn-load-demo-skills"
            >
              <Sparkles className="h-4 w-4 text-[#0D7377]" aria-hidden="true" />
              <span>Load Sample Skills ({profile.skills?.length || 5})</span>
            </Button>
          </div>

          <div className="mt-4 grid gap-3 rounded-xl border border-[#B7D3CE] bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#667477]">
                CGPA
              </span>
              <p className="mt-0.5 text-sm font-bold text-[#021227] tabular-nums">
                {profile.education?.gpa} / 10
              </p>
            </div>
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#667477]">
                10th / 12th
              </span>
              <p className="mt-0.5 text-sm font-bold text-[#021227] tabular-nums">
                {profile.education?.marks_10th}% / {profile.education?.marks_12th}%
              </p>
            </div>
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#667477]">
                Target Domain
              </span>
              <p className="mt-0.5 text-sm font-bold text-[#021227]">
                {profile.target_domain}
              </p>
            </div>
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#667477]">
                Location
              </span>
              <p className="mt-0.5 text-sm font-bold text-[#021227]">{profile.location}</p>
            </div>
          </div>
        </div>
      )}

      {/* Main Two-Column Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Skill Inventory */}
        <aside className="lg:col-span-4">
          <div className="surface-card sticky top-24 p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-[#021227]">
                Your Skills
              </h2>
              <p className="mt-1 text-sm text-[#667477]">
                Select skills from the catalog or add your own to evaluate job compatibility.
              </p>
            </div>

            <div className="space-y-3">
              <Select onValueChange={addSkill} value="">
                <SelectTrigger data-testid="skill-select" aria-label="Select a skill">
                  <SelectValue placeholder="Select a catalog skill..." />
                </SelectTrigger>
                <SelectContent>
                  {availableSkills.map((skill) => (
                    <SelectItem key={skill.skill_id} value={skill.skill_name}>
                      {skill.skill_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#E1E5E2]" />
                <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[#667477]">
                  or type custom
                </span>
                <div className="flex-grow border-t border-[#E1E5E2]" />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addSkill(newSkill);
                }}
                className="flex gap-2"
              >
                <Input
                  value={newSkill}
                  onChange={(e) => setNewSkill(e.target.value)}
                  placeholder="Type custom skill..."
                  aria-label="Custom skill name"
                  data-testid="custom-skill-input"
                />
                <Button
                  type="submit"
                  variant="outline"
                  className="border-[#0D7377] text-[#0D7377] hover:bg-[#DCE9E6]/50"
                  data-testid="btn-add-skill"
                  aria-label="Add skill"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </Button>
              </form>
            </div>

            <div className="min-h-[120px] rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] p-3.5">
              {selectedSkills.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#667477]">
                  No skills added yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {selectedSkills.map((skill, idx) => (
                    <span
                      key={skill}
                      data-testid={`skill-chip-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#B7D3CE] bg-white px-3 py-1 text-xs font-semibold text-[#021227] shadow-soft"
                    >
                      <span>{skill}</span>
                      <button
                        type="button"
                        onClick={() => removeSkill(skill)}
                        data-testid={`remove-skill-${idx}`}
                        aria-label={`Remove ${skill}`}
                        className="rounded-full p-0.5 text-[#667477] hover:bg-[#FCECEB] hover:text-[#A22C28]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <Button
              onClick={handleMatch}
              disabled={loading || selectedSkills.length === 0}
              className="w-full bg-[#0D7377] text-white hover:bg-[#0A5C60]"
              data-testid="btn-match"
            >
              {loading
                ? "Analyzing Compatibility..."
                : `Find Matching Jobs (${selectedSkills.length} Skills)`}
            </Button>
          </div>
        </aside>

        {/* Right: Compatibility Results */}
        <section className="space-y-4 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-[#021227]">
              Role Compatibility &amp; Skill Gaps
            </h2>
            {matches.length > 0 && (
              <StatusBadge variant="teal">{matches.length} Matches Found</StatusBadge>
            )}
          </div>

          {matches.length === 0 ? (
            <EmptyState
              icon={Target}
              title="Ready to analyze your skill compatibility"
              description='Add your skills on the left and click "Find Matching Jobs" to inspect strengths and missing skills.'
            />
          ) : (
            <div className="space-y-4">
              {matches.map((match, idx) => {
                const pct = match.match_percentage || 0;
                return (
                  <article
                    key={match.job.job_id || idx}
                    data-testid={`match-card-${idx}`}
                    className="surface-card p-6 space-y-4"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge
                            variant={match.job.demand_level === "High" ? "teal" : "neutral"}
                          >
                            {match.job.demand_level} Demand
                          </StatusBadge>
                          <span className="text-xs font-medium text-[#667477]">
                            {match.job.category}
                          </span>
                        </div>
                        <h3 className="mt-2 font-display text-xl font-bold text-[#021227]">
                          {match.job.job_title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-3 sm:text-right">
                        <div>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#667477]">
                            Compatibility
                          </span>
                          <p className="font-display text-2xl font-bold text-[#0D7377] tabular-nums">
                            {pct}%
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Visual Match Bar */}
                    <div className="space-y-1.5">
                      <Progress value={pct} className="h-2" />
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#667477]">
                        <span>
                          Avg. Salary:{" "}
                          <strong className="text-[#021227] tabular-nums">
                            ₹{(match.job.avg_salary / 100000).toFixed(1)}L / yr
                          </strong>
                          {match.supporting_role_requirements?.formula && (
                            <span className="ml-2 text-[#667477]">
                              • {match.supporting_role_requirements.formula}
                            </span>
                          )}
                          {match.supporting_role_requirements?.live_matching_opportunities > 0 && (
                            <span className="ml-2 font-medium text-[#0D7377]">
                              • {match.supporting_role_requirements.live_matching_opportunities} live listings
                            </span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => navigate(`/jigyasa/job/${match.job.job_id}`)}
                          className="inline-flex items-center gap-1 font-semibold text-[#0D7377] hover:underline"
                        >
                          <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Role Details</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Strengths & Gaps */}
                    <div className="grid gap-4 border-t border-[#E1E5E2] pt-4 sm:grid-cols-2">
                      <div className="rounded-xl border border-[#B7D3CE] bg-[#DCE9E6]/55 p-4">
                        <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#0D7377]">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Strengths ({match.matching_skills.length})</span>
                        </h4>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {match.matching_skills.map((skill, sidx) => (
                            <StatusBadge key={sidx} variant="teal">
                              {skill}
                            </StatusBadge>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#F2D59B] bg-[#FEF6E6]/75 p-4">
                        <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#9A5B13]">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {match.missing_skills.length > 0
                              ? `Priority Gaps (${match.skill_gap_count})`
                              : "All Required Skills Met"}
                          </span>
                        </h4>
                        {match.missing_skills.length > 0 ? (
                          <>
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {(match.priority_gaps?.length ? match.priority_gaps : match.missing_skills.map((s) => ({ skill: s }))).map((gap, sidx) => (
                                <StatusBadge key={sidx} variant="warning">
                                  {gap.skill}
                                  {gap.market_score ? ` (${gap.market_score}/100)` : ""}
                                </StatusBadge>
                              ))}
                            </div>
                            {match.suggested_improvement_sequence?.length > 0 && (
                              <p className="mt-2 text-xs text-[#7D490E]">
                                Suggested order: {match.suggested_improvement_sequence.join(" → ")}
                              </p>
                            )}
                            {user && (
                              <button
                                type="button"
                                onClick={() => handleTrackGapInUnnati(match)}
                                className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#0D7377] hover:underline"
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Add Gap Goal to Unnati</span>
                              </button>
                            )}
                          </>
                        ) : (
                          <p className="mt-2 text-xs text-[#0D7377]">
                            Your current skill set covers all listed requirements for this role.
                          </p>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default Samarthya;
