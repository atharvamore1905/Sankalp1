import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  ArrowRight,
  Compass,
  BarChart3,
  Brain,
  Target,
  TrendingUp,
  Users,
  Lock,
  CheckCircle2,
  GraduationCap,
  Briefcase,
  RefreshCw,
  Award,
  Sparkles,
  BookOpen,
  Layers,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ds";
import { API } from "../lib/api";

const Home = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [livePreview, setLivePreview] = useState({
    jobsCount: null,
    avgSalaryLakhs: null,
    topDomain: null,
    sampleRoles: [],
    topSkills: [],
  });

  useEffect(() => {
    let active = true;
    const fetchPublicPreview = async () => {
      try {
        const [insightsRes, jobsRes] = await Promise.all([
          axios.get(`${API}/drishtikon/insights`),
          axios.get(`${API}/jigyasa/jobs`),
        ]);
        if (!active) return;
        const insights = insightsRes.data || {};
        const jobs = jobsRes.data?.jobs || [];
        setLivePreview({
          jobsCount: insights.total_jobs_analyzed ?? (jobs.length || null),
          avgSalaryLakhs: insights.salary_insights?.average
            ? (insights.salary_insights.average / 100000).toFixed(1)
            : null,
          topDomain: insights.trending_domains?.[0]?.domain || null,
          sampleRoles: jobs.slice(0, 3),
          topSkills: (insights.top_emerging_skills || []).slice(0, 5),
        });
      } catch {
        // Non-fatal if backend offline during initial render; preview degrades gracefully
      }
    };
    fetchPublicPreview();
    return () => {
      active = false;
    };
  }, []);

  const problems = [
    {
      number: "01",
      title: "Students struggle to identify suitable career paths",
      detail: "Choosing between degrees, domains, and specializations without structured fit criteria creates early uncertainty.",
    },
    {
      number: "02",
      title: "Lack of visibility into changing industry requirements",
      detail: "Hiring demand, compensation ranges, and required toolchains evolve faster than static syllabi.",
    },
    {
      number: "03",
      title: "Uncertainty around missing skills",
      detail: "Learners often study disconnected topics without knowing which exact competencies separate them from target roles.",
    },
    {
      number: "04",
      title: "Career planning is fragmented across platforms",
      detail: "Course catalogs, market data, skill assessments, and milestone trackers rarely speak to each other.",
    },
    {
      number: "05",
      title: "Guidance rarely connects current abilities to future roles",
      detail: "Aspirants need a coherent system that bridges where they stand today with actionable next milestones.",
    },
  ];

  const approachStages = [
    {
      stage: "Discover",
      module: "Jigyasa",
      description: "Explore curated colleges, courses, job roles, and in-demand skills in one searchable catalog.",
    },
    {
      stage: "Understand",
      module: "Drishtikon & Samarthya",
      description: "Inspect market salary trends alongside your personal skill-to-job match and capability gaps.",
    },
    {
      stage: "Plan",
      module: "Margadarshak",
      description: "Receive deterministic career recommendations and a structured 4-stage learning roadmap.",
    },
    {
      stage: "Develop",
      module: "Sahyog",
      description: "Learn with curated resources, peer discussions, and mentor guidance aligned to your domain.",
    },
    {
      stage: "Track",
      module: "Unnati",
      description: "Import your roadmap into milestones, track completion percentages, and stay ahead of deadlines.",
    },
  ];

  const modules = [
    {
      name: "Jigyasa",
      eyebrow: "Discovery",
      title: "Explore trending skills, courses & roles",
      description:
        "Discover curated colleges, technical skills, certifications, and career roles with instant search and filtering.",
      icon: Compass,
      accentBg: "bg-[#DCE9E6]",
      accentText: "text-[#0D7377]",
      path: "/jigyasa",
      isPublic: true,
      previewLabel: "Catalog Preview",
      previewItems:
        livePreview.sampleRoles.length > 0
          ? livePreview.sampleRoles.map(
              (r) => `${r.job_title} • ₹${(r.avg_salary / 100000).toFixed(1)}L`
            )
          : ["Colleges & Degree Programs", "Structured Technical Skills", "Curated Industry Job Roles"],
    },
    {
      name: "Drishtikon",
      eyebrow: "Market Intelligence",
      title: "Understand market trends & compensation",
      description:
        "Analyze high-demand roles, average salary benchmarks by domain, and top emerging skills with clear charts.",
      icon: BarChart3,
      accentBg: "bg-[#E8EEF5]",
      accentText: "text-[#021227]",
      path: "/drishtikon",
      isPublic: true,
      previewLabel: "Market Snapshot",
      previewItems:
        livePreview.topSkills.length > 0
          ? livePreview.topSkills.slice(0, 3).map((s) => `${s.skill} (${s.demand} role mentions)`)
          : ["Salary Trends by Domain", "Trending Industry Domains", "Emerging Skill Demand"],
    },
    {
      name: "Margadarshak",
      eyebrow: "Career Guidance",
      title: "AI counselor & 4-stage roadmaps",
      description:
        "Receive top career matches based on academics, domain interest, budget, and timeline, plus an interactive AI counselor.",
      icon: Brain,
      accentBg: "bg-[#DCE9E6]",
      accentText: "text-[#0D7377]",
      path: "/margadarshak",
      isPublic: false,
      previewLabel: "4-Stage Roadmap",
      previewItems: ["Stage 1: Foundation", "Stage 2: Learning", "Stage 3: Projects → Job Prep"],
    },
    {
      name: "Samarthya",
      eyebrow: "Skill Assessment",
      title: "Skill compatibility & capability gaps",
      description:
        "Compare your current skills against real job requirements to see match percentages, strengths, and missing skills.",
      icon: Target,
      accentBg: "bg-[#E8EEF5]",
      accentText: "text-[#021227]",
      path: "/samarthya",
      isPublic: false,
      previewLabel: "Gap Breakdown",
      previewItems: ["Matched Skills Highlighted", "Missing Skills Identified", "Sorted by Role Compatibility"],
    },
    {
      name: "Unnati",
      eyebrow: "Progress Tracking",
      title: "Milestones, deadlines & growth history",
      description:
        "Track completion across imported roadmap skills, courses, and custom goals with upcoming deadline visibility.",
      icon: TrendingUp,
      accentBg: "bg-[#DCE9E6]",
      accentText: "text-[#0D7377]",
      path: "/unnati",
      isPublic: false,
      previewLabel: "Milestone Controls",
      previewItems: ["Completion Rate Tracking", "Custom Goal Deadlines", "One-Click Roadmap Import"],
    },
    {
      name: "Sahyog",
      eyebrow: "Collaboration",
      title: "Peer discussions & mentor requests",
      description:
        "Ask questions, share guides and learning resources, and submit domain-specific mentorship requests.",
      icon: Users,
      accentBg: "bg-[#E8EEF5]",
      accentText: "text-[#021227]",
      path: "/sahyog",
      isPublic: false,
      previewLabel: "Community Space",
      previewItems: ["Questions, Guides & Resources", "Curated Career Playbooks", "Direct Mentor Requests"],
    },
  ];

  const audiences = [
    {
      icon: GraduationCap,
      title: "Students exploring career options",
      description: "Compare domains, degrees, and entry requirements early before committing to a specialization.",
    },
    {
      icon: Award,
      title: "Graduates preparing for employment",
      description: "Turn academic credentials into concrete skill plans and targeted job-readiness milestones.",
    },
    {
      icon: RefreshCw,
      title: "Individuals transitioning into new paths",
      description: "Benchmark transferable skills against target roles and close specific capability gaps efficiently.",
    },
    {
      icon: Briefcase,
      title: "Working professionals upskilling",
      description: "Track market demand and emerging tools to plan deliberate career progression.",
    },
    {
      icon: Layers,
      title: "People seeking structured direction",
      description: "Replace scattered bookmarks with one connected workspace from discovery to execution.",
    },
  ];

  const handleModuleClick = (module) => {
    if (!module.isPublic && !user) {
      navigate("/signin");
    } else {
      navigate(module.path);
    }
  };

  const scrollToEcosystem = () => {
    const el = document.getElementById("ecosystem");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    } else {
      navigate("/jigyasa");
    }
  };

  return (
    <div className="bg-[#F5F2EA] text-[#021227]" data-testid="home-page">
      {/* SECTION A — HERO (Warm Ivory canvas, Midnight Navy typography, Primary Teal actions) */}
      <section className="relative overflow-hidden border-b border-[#E1E5E2] bg-[#F5F2EA]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(circle at 86% 14%, rgba(13, 115, 119, 0.09), transparent 44%), radial-gradient(circle at 10% 90%, rgba(2, 18, 39, 0.04), transparent 46%)",
          }}
        />
        <div className="container-shell relative py-14 sm:py-20 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            {/* Hero Copy */}
            <div className="space-y-6 lg:col-span-6 animate-fade-up">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#B7D3CE] bg-[#DCE9E6] px-3.5 py-1.5 text-xs font-semibold tracking-wide text-[#0D7377]">
                <Sparkles className="h-3.5 w-3.5 text-[#0D7377]" aria-hidden="true" />
                <span>Career Development Ecosystem</span>
              </div>

              <h1
                className="font-display text-4xl font-bold leading-[1.1] tracking-tight text-[#021227] sm:text-5xl lg:text-[3.5rem]"
                data-testid="hero-title"
              >
                Your ambition deserves a direction.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[#667477] sm:text-lg">
                Discover opportunities, understand your potential and build a roadmap towards the career you want.
              </p>

              <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
                <Button
                  size="lg"
                  onClick={() => (user ? navigate("/dashboard") : navigate("/signup"))}
                  data-testid="get-started-btn"
                  className="h-12 bg-[#0D7377] px-7 text-base font-semibold text-white shadow-card hover:bg-[#0A5C60]"
                >
                  <span>{user ? "Go to Workspace" : "Start Your Journey"}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={scrollToEcosystem}
                  data-testid="explore-btn"
                  className="h-12 border-[#021227] bg-white px-7 text-base font-semibold text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/45 hover:text-[#0D7377]"
                >
                  Explore Sankalp
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-[#667477]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#0D7377]" aria-hidden="true" />
                  Six integrated career modules
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#0D7377]" aria-hidden="true" />
                  Instant Guest Demo access
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#0D7377]" aria-hidden="true" />
                  Live catalog &amp; market insights
                </span>
              </div>
            </div>

            {/* Product Preview Frame */}
            <div className="lg:col-span-6">
              <div
                aria-label="Preview of the Sankalp career workspace"
                className="overflow-hidden rounded-2xl border border-[#CBD2CE] bg-white text-[#021227] shadow-elevated"
              >
                {/* Midnight Navy Window Header */}
                <div className="flex items-center justify-between border-b border-[#0B203B] bg-[#021227] px-5 py-3.5 text-[#F5F2EA]">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#0D7377]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#DCE9E6]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
                    <span className="ml-2 text-xs font-semibold text-[#CBD6E2]">
                      Career Workspace Preview
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0D7377]/60 bg-[#0D7377]/30 px-2.5 py-0.5 text-[11px] font-semibold text-[#DCE9E6]">
                    {livePreview.jobsCount ? `${livePreview.jobsCount} Live Roles` : "Ecosystem Ready"}
                  </span>
                </div>

                {/* Preview Body */}
                <div className="grid gap-4 bg-[#FAF8F3] p-5 sm:grid-cols-2">
                  {/* Card 1: Margadarshak 4-Stage Plan */}
                  <div className="rounded-xl border border-[#E1E5E2] bg-white p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0D7377]">
                        Margadarshak Roadmap
                      </span>
                      <Brain className="h-4 w-4 text-[#0D7377]" aria-hidden="true" />
                    </div>
                    <p className="mt-1 font-display text-base font-semibold text-[#021227]">
                      4-Stage Progression
                    </p>
                    <ol className="mt-3 space-y-2 text-xs">
                      {[
                        { s: "1. Foundation", t: "Core prerequisites & tooling" },
                        { s: "2. Learning", t: "Specialized courses & frameworks" },
                        { s: "3. Projects", t: "Applied portfolio implementations" },
                        { s: "4. Job Prep", t: "Assessments & interview readiness" },
                      ].map((item) => (
                        <li
                          key={item.s}
                          className="flex items-center justify-between rounded-lg bg-[#F5F2EA] px-2.5 py-1.5"
                        >
                          <span className="font-semibold text-[#021227]">{item.s}</span>
                          <span className="text-[#667477]">{item.t}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Card 2: Drishtikon & Samarthya Snapshot */}
                  <div className="flex flex-col gap-4">
                    <div className="rounded-xl border border-[#E1E5E2] bg-white p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0D7377]">
                          Drishtikon Insights
                        </span>
                        <BarChart3 className="h-4 w-4 text-[#0D7377]" aria-hidden="true" />
                      </div>
                      <div className="mt-2.5 flex items-baseline justify-between gap-2">
                        <div>
                          <p className="text-xs text-[#667477]">Catalog Avg. Salary</p>
                          <p className="font-display text-2xl font-bold text-[#021227] tabular-nums">
                            {livePreview.avgSalaryLakhs ? `₹${livePreview.avgSalaryLakhs}L` : "Live Data"}
                          </p>
                        </div>
                        {livePreview.topDomain && (
                          <StatusBadge variant="teal">{livePreview.topDomain}</StatusBadge>
                        )}
                      </div>
                    </div>

                    <div className="flex-1 rounded-xl border border-[#E1E5E2] bg-white p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0D7377]">
                          Samarthya Skill Gap
                        </span>
                        <Target className="h-4 w-4 text-[#0D7377]" aria-hidden="true" />
                      </div>
                      <p className="mt-1.5 text-xs text-[#667477]">
                        Match your current skills against real role requirements:
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        <span className="rounded-md bg-[#DCE9E6] px-2 py-0.5 text-[11px] font-semibold text-[#0D7377]">
                          ✓ Python
                        </span>
                        <span className="rounded-md bg-[#DCE9E6] px-2 py-0.5 text-[11px] font-semibold text-[#0D7377]">
                          ✓ SQL
                        </span>
                        <span className="rounded-md bg-[#E8EEF5] px-2 py-0.5 text-[11px] font-semibold text-[#021227]">
                          + Missing Gap
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Preview Footer Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E1E5E2] bg-white px-5 py-3 text-xs text-[#667477]">
                  <span>Publicly browse Jigyasa &amp; Drishtikon, or sign in for full tracking.</span>
                  <button
                    type="button"
                    onClick={() => navigate("/jigyasa")}
                    className="inline-flex items-center gap-1 font-semibold text-[#0D7377] hover:underline"
                  >
                    <span>Open Jigyasa</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION B — THE PROBLEM */}
      <section className="border-b border-[#E1E5E2] bg-white py-16 sm:py-20">
        <div className="container-shell">
          <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D7377]">
                Why Sankalp Exists
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold text-[#021227] sm:text-4xl">
                Career decisions shouldn’t rely on guesswork or scattered tabs.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-[#667477]">
                Most learners and early-career professionals have ambition, but lack a single reliable system that links industry reality to their daily learning steps.
              </p>
            </div>

            <div className="lg:col-span-7">
              <div className="divide-y divide-[#E1E5E2] overflow-hidden rounded-2xl border border-[#E1E5E2] bg-[#FAF8F3] shadow-soft">
                {problems.map((problem) => (
                  <div
                    key={problem.number}
                    className="flex items-start gap-4 p-5 transition-colors hover:bg-white"
                  >
                    <span className="font-mono text-xs font-bold text-[#0D7377] pt-1">
                      {problem.number}
                    </span>
                    <div>
                      <h3 className="font-sans text-base font-semibold text-[#021227]">
                        {problem.title}
                      </h3>
                      <p className="mt-1 text-sm text-[#667477]">{problem.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION C — THE SANKALP APPROACH */}
      <section className="border-b border-[#E1E5E2] bg-[#F5F2EA] py-16 sm:py-20">
        <div className="container-shell">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D7377]">
              The Sankalp Approach
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-[#021227] sm:text-4xl">
              Discover → Understand → Plan → Develop → Track
            </h2>
            <p className="mt-3 text-base text-[#667477]">
              Each stage flows directly into the next, turning broad exploration into concrete skill milestones.
            </p>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-5">
            {approachStages.map((item, idx) => (
              <div
                key={item.stage}
                className="relative flex flex-col justify-between rounded-2xl border border-[#E1E5E2] bg-white p-5 shadow-soft"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#0D7377] text-xs font-bold text-white">
                      {idx + 1}
                    </span>
                    {idx < approachStages.length - 1 && (
                      <ArrowRight
                        className="hidden h-4 w-4 text-[#0D7377] md:block"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <h3 className="mt-4 font-display text-xl font-bold text-[#021227]">
                    {item.stage}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#667477]">
                    {item.description}
                  </p>
                </div>
                <div className="mt-4 border-t border-[#E1E5E2] pt-3">
                  <span className="text-xs font-semibold text-[#0D7377]">
                    Powered by {item.module}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION D — EXPLORE THE ECOSYSTEM */}
      <section id="ecosystem" className="border-b border-[#E1E5E2] bg-white py-16 sm:py-20">
        <div className="container-shell">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D7377]">
                Explore the Ecosystem
              </p>
              <h2
                className="mt-2 font-display text-3xl font-bold text-[#021227] sm:text-4xl"
                data-testid="modules-section-title"
              >
                Six purpose-built modules working together
              </h2>
            </div>
            <p className="max-w-md text-sm text-[#667477]">
              Browse Jigyasa and Drishtikon openly, or sign in (including instant Guest Mode) to unlock personalized roadmaps, skill matching, tracking, and community support.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {modules.map((mod) => {
              const Icon = mod.icon;
              const isLocked = !mod.isPublic && !user;

              return (
                <article
                  key={mod.name}
                  className="surface-card surface-interactive flex flex-col justify-between p-6"
                  data-testid={`module-card-${mod.name.toLowerCase()}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${mod.accentBg} ${mod.accentText}`}>
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      {isLocked ? (
                        <StatusBadge
                          variant="neutral"
                          icon={Lock}
                          data-testid={`lock-badge-${mod.name.toLowerCase()}`}
                        >
                          Sign in required
                        </StatusBadge>
                      ) : (
                        <StatusBadge variant="teal">
                          {mod.isPublic ? "Open Access" : "Unlocked"}
                        </StatusBadge>
                      )}
                    </div>

                    <p className="mt-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#0D7377]">
                      {mod.name} • {mod.eyebrow}
                    </p>
                    <h3 className="mt-1 font-display text-xl font-bold text-[#021227]">
                      {mod.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#667477]">
                      {mod.description}
                    </p>

                    {/* Realistic module capability preview */}
                    <div className="mt-4 rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] p-3.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667477]">
                        {mod.previewLabel}
                      </p>
                      <ul className="mt-2 space-y-1.5 text-xs text-[#021227]">
                        {mod.previewItems.map((item, idx) => (
                          <li key={idx} className="flex items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#0D7377]" />
                            <span className="truncate">{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="mt-5 pt-2">
                    <Button
                      type="button"
                      onClick={() => handleModuleClick(mod)}
                      data-testid={`explore-btn-${mod.name.toLowerCase()}`}
                      variant={isLocked ? "outline" : "default"}
                      className={
                        isLocked
                          ? "w-full border-[#021227] bg-white text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
                          : "w-full bg-[#0D7377] text-white hover:bg-[#0A5C60]"
                      }
                    >
                      <span>{isLocked ? "Sign In to Access" : `Open ${mod.name}`}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION E — WHO IS SANKALP FOR? */}
      <section className="border-b border-[#E1E5E2] bg-[#F5F2EA] py-16 sm:py-20">
        <div className="container-shell">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D7377]">
              Who Sankalp Serves
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-[#021227] sm:text-4xl">
              Built for every stage of career clarity
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {audiences.map((aud) => {
              const Icon = aud.icon;
              return (
                <div
                  key={aud.title}
                  className="surface-card flex items-start gap-4 p-5"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#DCE9E6] text-[#0D7377]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-sans text-base font-semibold text-[#021227]">
                      {aud.title}
                    </h3>
                    <p className="mt-1 text-sm text-[#667477]">{aud.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION F — FINAL CTA (Midnight Navy Structural Banner + Primary Teal CTA) */}
      <section className="bg-[#FAF8F3] py-16 sm:py-20">
        <div className="container-shell">
          <div className="relative overflow-hidden rounded-3xl border border-[#0B203B] bg-[#021227] px-6 py-12 text-center text-[#F5F2EA] shadow-elevated sm:px-12 sm:py-16">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 50% 0%, rgba(13, 115, 119, 0.28), transparent 62%)",
              }}
            />
            <div className="relative mx-auto max-w-2xl space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#0D7377]/60 bg-[#0D7377]/25 px-3.5 py-1 text-xs font-semibold text-[#DCE9E6]">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ready when you are</span>
              </div>
              <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">
                Your next step starts with clarity.
              </h2>
              <p className="text-base text-[#CBD6E2]">
                Create your account to save roadmaps and track milestones, or explore the entire ecosystem immediately in Guest Mode.
              </p>
              <div className="flex flex-col justify-center gap-3 pt-2 sm:flex-row">
                <Button
                  size="lg"
                  onClick={() => (user ? navigate("/dashboard") : navigate("/signup"))}
                  className="h-12 bg-[#0D7377] px-8 text-base font-semibold text-white hover:bg-[#149196]"
                >
                  <span>{user ? "Open Workspace" : "Start Your Journey"}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                {!user && (
                  <Button
                    size="lg"
                    variant="outline"
                    onClick={() => navigate("/signin")}
                    className="h-12 border-white/25 bg-white/5 px-8 text-base font-semibold text-[#F5F2EA] hover:bg-white/15 hover:text-white"
                  >
                    Sign In or Try Guest Mode
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
