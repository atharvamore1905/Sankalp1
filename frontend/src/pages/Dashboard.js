import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import axios from "axios";
import {
  Brain,
  Target,
  Users,
  TrendingUp,
  Compass,
  BarChart3,
  ArrowRight,
  CheckCircle2,
  Clock,
  Calendar,
  MapPin,
  Briefcase,
  Sparkles,
  UserCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { API } from "../lib/api";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  PageHeader,
  StatCard,
  StatusBadge,
  GuestBanner,
  LoadingState,
  EmptyState,
} from "@/components/ds";

const Dashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [progressData, setProgressData] = useState(null);
  const [jobsPreview, setJobsPreview] = useState([]);

  useEffect(() => {
    let active = true;
    const loadDashboardData = async () => {
      if (!user) return;
      setLoading(true);
      try {
        const [profileRes, progressRes, jobsRes] = await Promise.allSettled([
          axios.get(`${API}/samarthya/profile`, { withCredentials: true }),
          axios.get(`${API}/unnati/${user.id}`, { withCredentials: true }),
          axios.get(`${API}/jigyasa/jobs`),
        ]);

        if (!active) return;

        if (profileRes.status === "fulfilled") {
          setProfile(profileRes.value.data?.profile || null);
        }
        if (progressRes.status === "fulfilled") {
          setProgressData(progressRes.value.data || null);
        }
        if (jobsRes.status === "fulfilled") {
          setJobsPreview((jobsRes.value.data?.jobs || []).slice(0, 4));
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadDashboardData();
    return () => {
      active = false;
    };
  }, [user]);

  const stats = progressData?.stats || {
    total: 0,
    completed: 0,
    in_progress: 0,
    not_started: 0,
    completion_rate: 0,
  };
  const items = progressData?.items || [];
  const upcomingDeadlines = progressData?.upcoming_deadlines || [];
  const userSkills = profile?.skills || [];

  const recommendedSteps = [
    ...(items.length === 0
      ? [
          {
            title: "Generate a personalized 4-stage roadmap",
            description: "Use your academic profile and goals in Margadarshak to build a structured plan.",
            cta: "Open Margadarshak",
            path: "/margadarshak",
            icon: Brain,
          },
        ]
      : [
          {
            title: "Update your active learning milestones",
            description: `You have ${stats.in_progress} in-progress and ${stats.not_started} upcoming items in Unnati.`,
            cta: "Track in Unnati",
            path: "/unnati",
            icon: TrendingUp,
          },
        ]),
    {
      title:
        userSkills.length > 0
          ? `Match your ${userSkills.length} saved skills to job roles`
          : "Assess your current skill compatibility",
      description: "See which job roles match your skillset and identify missing skills to learn next.",
      cta: "Open Samarthya",
      path: "/samarthya",
      icon: Target,
    },
    {
      title: "Explore market salaries & top emerging skills",
      description: "Review live domain demand and compensation benchmarks in Drishtikon.",
      cta: "View Drishtikon",
      path: "/drishtikon",
      icon: BarChart3,
    },
  ];

  const modules = [
    {
      name: "MARGADARSHAK",
      title: "AI Career Path & Counselor",
      icon: Brain,
      path: "/margadarshak",
    },
    {
      name: "SAMARTHYA",
      title: "Skills-to-Jobs Mapping",
      icon: Target,
      path: "/samarthya",
    },
    {
      name: "UNNATI",
      title: "Progress & Milestones",
      icon: TrendingUp,
      path: "/unnati",
    },
    {
      name: "SAHYOG",
      title: "Community & Mentors",
      icon: Users,
      path: "/sahyog",
    },
    {
      name: "JIGYASA",
      title: "Explore Roles & Colleges",
      icon: Compass,
      path: "/jigyasa",
    },
    {
      name: "DRISHTIKON",
      title: "Market Intelligence",
      icon: BarChart3,
      path: "/drishtikon",
    },
  ];

  return (
    <div className="space-y-6" data-testid="dashboard-page">
      {/* Welcome Header */}
      <PageHeader
        eyebrow={user?.is_guest ? "Guest Workspace" : "Personal Career Workspace"}
        title={`Welcome back, ${user?.name || "Student"}.`}
        subtitle="Let's make your next career move count. Review your direction, progress milestones, and market opportunities below."
        titleTestId="welcome-message"
        meta={
          user?.is_guest ? (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-[#B7D3CE] bg-[#DCE9E6] px-3 py-1 text-xs font-semibold text-[#0D7377]"
              data-testid="dashboard-demo-badge"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#0D7377]" aria-hidden="true" />
              <span>Guest Demo Mode</span>
            </span>
          ) : null
        }
        actions={
          <>
            <Button
              type="button"
              onClick={() => navigate("/margadarshak")}
              className="bg-[#0D7377] text-white font-semibold hover:bg-[#0A5C60]"
            >
              <Brain className="h-4 w-4" aria-hidden="true" />
              <span>Career Counselor</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/profile")}
              className="border-[#021227] bg-white text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
            >
              <UserCircle className="h-4 w-4" aria-hidden="true" />
              <span>Profile</span>
            </Button>
          </>
        }
      />

      {user?.is_guest && (
        <GuestBanner
          testId="demo-hero-banner"
          ctaTestId="btn-demo-banner-signup"
          title="Exploring Sankalp in Guest Demo Mode"
          description="You have full interactive access to career roadmaps, skill matching, progress tracking, and peer collaboration in an isolated session."
          onSignup={() => navigate("/signup")}
        />
      )}

      {loading ? (
        <LoadingState cards={4} columns={2} label="Loading dashboard overview" />
      ) : (
        <>
          {/* Progress Overview KPI Row */}
          <section aria-labelledby="progress-overview-heading" className="space-y-3">
            <h2 id="progress-overview-heading" className="sr-only">
              Progress Overview
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Completion Rate"
                value={`${stats.completion_rate}%`}
                hint={`${stats.completed} of ${stats.total} milestones done`}
                icon={TrendingUp}
                tone="teal"
              />
              <StatCard
                label="In Progress"
                value={stats.in_progress}
                hint="Active Unnati items"
                icon={Clock}
                tone="navy"
              />
              <StatCard
                label="Completed"
                value={stats.completed}
                hint="Verified milestones"
                icon={CheckCircle2}
                tone="teal"
              />
              <StatCard
                label="Profile Skills"
                value={userSkills.length}
                hint={profile?.target_domain || "Set domain in Profile"}
                icon={Target}
                tone="navy"
              />
            </div>
          </section>

          {/* Career Direction + Progress & Roadmap Snapshot */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Career Direction Card */}
            <section className="surface-card flex flex-col justify-between p-6 lg:col-span-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0D7377]">
                    Career Direction
                  </span>
                  <Link
                    to="/profile"
                    className="text-xs font-semibold text-[#0D7377] hover:underline"
                  >
                    Edit Profile
                  </Link>
                </div>

                {profile?.target_domain || userSkills.length > 0 ? (
                  <>
                    <div>
                      <h2 className="font-display text-2xl font-bold text-[#021227]">
                        {profile?.target_domain || "Direction in progress"}
                      </h2>
                      {profile?.headline && (
                        <p className="mt-1 text-sm text-[#667477]">{profile.headline}</p>
                      )}
                    </div>

                    {profile?.location && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#667477]">
                        <MapPin className="h-3.5 w-3.5 text-[#0D7377]" aria-hidden="true" />
                        <span>{profile.location}</span>
                      </div>
                    )}

                    {Array.isArray(profile?.preferred_roles) && profile.preferred_roles.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-[#667477]">Target Roles</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {profile.preferred_roles.map((role) => (
                            <StatusBadge key={role} variant="teal">
                              {role}
                            </StatusBadge>
                          ))}
                        </div>
                      </div>
                    )}

                    {userSkills.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-[#667477]">Tracked Skills</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {userSkills.slice(0, 6).map((skill) => (
                            <StatusBadge key={skill} variant="neutral">
                              {skill}
                            </StatusBadge>
                          ))}
                          {userSkills.length > 6 && (
                            <StatusBadge variant="neutral">+{userSkills.length - 6} more</StatusBadge>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#B7D3CE] bg-[#FAF8F3] p-5">
                    <h2 className="font-display text-lg font-bold text-[#021227]">
                      Define your target career direction
                    </h2>
                    <p className="mt-1.5 text-sm text-[#667477]">
                      Add your preferred domain, education details, and skills in your profile or generate recommendations in Margadarshak.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        onClick={() => navigate("/profile")}
                        className="bg-[#0D7377] text-white hover:bg-[#0A5C60]"
                      >
                        Complete Profile
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate("/margadarshak")}
                        className="border-[#021227] text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
                      >
                        Run Margadarshak
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-[#E1E5E2] pt-4 text-xs text-[#667477]">
                <span>Overall milestone progress</span>
                <span className="font-semibold text-[#0D7377] tabular-nums">
                  {stats.completion_rate}%
                </span>
              </div>
              <Progress value={stats.completion_rate} className="mt-2 h-2" />
            </section>

            {/* Career Roadmap & Recent Activity (from Unnati) */}
            <section className="surface-card p-6 lg:col-span-7">
              <div className="flex items-center justify-between gap-2 border-b border-[#E1E5E2] pb-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0D7377]">
                    Roadmap &amp; Recent Activity
                  </span>
                  <h2 className="font-display text-xl font-bold text-[#021227]">
                    Active Milestones in Unnati
                  </h2>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => navigate("/unnati")}
                  className="border-[#021227] text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
                >
                  <span>View All</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>

              {items.length === 0 ? (
                <div className="py-8">
                  <EmptyState
                    icon={TrendingUp}
                    title="No milestones tracked yet"
                    description="Generate a 4-stage roadmap in Margadarshak and import it into Unnati, or add a custom goal."
                    className="border-0 bg-[#FAF8F3] shadow-none py-8"
                    action={
                      <Button
                        size="sm"
                        onClick={() => navigate("/margadarshak")}
                        className="bg-[#0D7377] text-white hover:bg-[#0A5C60]"
                      >
                        Generate Career Roadmap
                      </Button>
                    }
                  />
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {items.slice(0, 4).map((item) => {
                    const statusVariant =
                      item.status === "completed"
                        ? "teal"
                        : item.status === "in_progress"
                        ? "navy"
                        : "neutral";
                    const statusLabel =
                      item.status === "completed"
                        ? "Completed"
                        : item.status === "in_progress"
                        ? "In Progress"
                        : "Not Started";

                    return (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] p-4 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge variant={statusVariant}>{statusLabel}</StatusBadge>
                            <span className="text-xs capitalize text-[#667477]">
                              {String(item.type || "goal").replace("_", " ")}
                            </span>
                          </div>
                          <p className="truncate font-semibold text-[#021227]">{item.title}</p>
                        </div>

                        <div className="flex items-center gap-4 sm:shrink-0">
                          {item.due_date && (
                            <span className="inline-flex items-center gap-1 text-xs text-[#667477]">
                              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                              {new Date(item.due_date).toLocaleDateString()}
                            </span>
                          )}
                          <span className="w-12 text-right text-sm font-bold text-[#0D7377] tabular-nums">
                            {Math.round(item.percent_complete || 0)}%
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {upcomingDeadlines.length > 0 && (
                    <div className="mt-3 flex items-center justify-between rounded-xl border border-[#B7D3CE] bg-[#DCE9E6]/60 px-4 py-2.5 text-xs text-[#021227]">
                      <span className="font-semibold">
                        Next deadline: {upcomingDeadlines[0].title}
                      </span>
                      <span className="font-semibold text-[#0D7377] tabular-nums">
                        {new Date(upcomingDeadlines[0].due_date).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Recommended Next Steps + Opportunity Discovery */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Recommended Next Steps */}
            <section className="surface-card p-6 lg:col-span-5">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0D7377]">
                Recommended Next Steps
              </span>
              <h2 className="mt-1 font-display text-xl font-bold text-[#021227]">
                Actionable paths forward
              </h2>
              <div className="mt-4 space-y-3">
                {recommendedSteps.map((step) => {
                  const Icon = step.icon;
                  return (
                    <button
                      key={step.path}
                      type="button"
                      onClick={() => navigate(step.path)}
                      className="flex w-full items-start gap-3.5 rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] p-4 text-left transition-colors hover:border-[#0D7377]/45 hover:bg-[#DCE9E6]/40"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#DCE9E6] text-[#0D7377]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#021227]">{step.title}</p>
                        <p className="mt-0.5 text-xs text-[#667477]">{step.description}</p>
                        <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#0D7377]">
                          <span>{step.cta}</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Opportunity Discovery (from Jigyasa) */}
            <section className="surface-card p-6 lg:col-span-7">
              <div className="flex items-center justify-between gap-2 border-b border-[#E1E5E2] pb-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0D7377]">
                    Opportunity Discovery
                  </span>
                  <h2 className="font-display text-xl font-bold text-[#021227]">
                    Roles from Jigyasa
                  </h2>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => navigate("/jigyasa")}
                  className="border-[#021227] text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
                >
                  <span>Browse Catalog</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>

              {jobsPreview.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#667477]">
                  Open Jigyasa to explore colleges, skills, and job roles.
                </p>
              ) : (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {jobsPreview.map((job) => (
                    <button
                      key={job.job_id}
                      type="button"
                      onClick={() => navigate(`/jigyasa/job/${job.job_id}`)}
                      className="flex flex-col justify-between rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] p-4 text-left transition-colors hover:border-[#0D7377]/45 hover:bg-[#DCE9E6]/40"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#DCE9E6] text-[#0D7377]">
                            <Briefcase className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <StatusBadge variant={job.demand_level === "High" ? "teal" : "neutral"}>
                            {job.demand_level} Demand
                          </StatusBadge>
                        </div>
                        <h3 className="mt-3 font-sans text-sm font-bold text-[#021227]">
                          {job.job_title}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#667477]">{job.category}</p>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-[#E1E5E2] pt-2.5 text-xs">
                        <span className="font-semibold text-[#021227] tabular-nums">
                          ₹{(job.avg_salary / 100000).toFixed(1)}L / yr
                        </span>
                        <span className="font-semibold text-[#0D7377]">View details →</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* All Six Modules Quick Access */}
          <section aria-labelledby="modules-quick-heading" className="space-y-4">
            <div>
              <h2 id="modules-quick-heading" className="font-display text-xl font-bold text-[#021227]">
                Sankalp Ecosystem Modules
              </h2>
              <p className="text-sm text-[#667477]">
                Jump directly into any module in your career workspace.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {modules.map((module) => {
                const Icon = module.icon;
                return (
                  <div
                    key={module.name}
                    onClick={() => navigate(module.path)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate(module.path);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    data-testid={`dashboard-module-${module.name.toLowerCase()}`}
                    className="surface-card surface-interactive flex items-center justify-between gap-4 p-5 cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DCE9E6] text-[#0D7377]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0D7377]">
                          {module.name}
                        </p>
                        <p className="truncate font-display text-base font-semibold text-[#021227]">
                          {module.title}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
};

export default Dashboard;
