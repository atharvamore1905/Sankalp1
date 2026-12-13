import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  Search,
  Compass,
  BookOpen,
  Briefcase,
  Award,
  MapPin,
  Clock,
  ArrowRight,
  ArrowUpRight,
  TrendingUp,
  TrendingDown,
  Minus,
  Sparkles,
  ExternalLink,
  GraduationCap,
  X,
  Info,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { API, isSafeHttpUrl } from "../lib/api";
import { formatApiError } from "../lib/errors";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  PageHeader,
  StatusBadge,
  LoadingState,
  EmptyState,
  ErrorState,
  FreshnessBanner,
  formatIntelligenceTimestamp,
} from "@/components/ds";
import { cn } from "@/lib/utils";

function TrendStatusBadge({ status }) {
  const s = status || "Insufficient data";
  if (s === "Growing") {
    return (
      <StatusBadge variant="teal" icon={TrendingUp}>
        Growing
      </StatusBadge>
    );
  }
  if (s === "Emerging") {
    return (
      <StatusBadge variant="teal" icon={Sparkles}>
        Emerging
      </StatusBadge>
    );
  }
  if (s === "Declining") {
    return (
      <StatusBadge variant="danger" icon={TrendingDown}>
        Declining
      </StatusBadge>
    );
  }
  if (s === "Stable") {
    return (
      <StatusBadge variant="navy" icon={Minus}>
        Stable
      </StatusBadge>
    );
  }
  return (
    <StatusBadge variant="neutral" icon={Info}>
      Insufficient data
    </StatusBadge>
  );
}

const Jigyasa = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState("skills");
  const [searchTerm, setSearchTerm] = useState("");

  // Filters
  const [statusFilter, setStatusFilter] = useState("all");
  const [industryFilter, setIndustryFilter] = useState("all");
  const [experienceFilter, setExperienceFilter] = useState("all");
  const [jobTypeFilter, setJobTypeFilter] = useState("all");
  const [workModeFilter, setWorkModeFilter] = useState("all");
  const [locationFilter, setLocationFilter] = useState("default");
  const [daysFilter, setDaysFilter] = useState("30");
  const [freeOnlyFilter, setFreeOnlyFilter] = useState(false);

  // Intelligence & Catalog state
  const [overview, setOverview] = useState(null);
  const [trendingSkills, setTrendingSkills] = useState([]);
  const [catalogSkills, setCatalogSkills] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [geoSummary, setGeoSummary] = useState(null);
  const [oppFeedNotice, setOppFeedNotice] = useState("");
  const [emergingRoles, setEmergingRoles] = useState([]);
  const [catalogJobs, setCatalogJobs] = useState([]);
  const [learningResources, setLearningResources] = useState([]);
  const [colleges, setColleges] = useState([]);
  const [freshness, setFreshness] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchOverview();
  }, []);

  useEffect(() => {
    setStatusFilter("all");
    setIndustryFilter("all");
    setExperienceFilter("all");
    setJobTypeFilter("all");
    setWorkModeFilter("all");
    fetchTabData(activeTab, locationFilter);
  }, [activeTab]);

  const handleLocationFilterChange = (nextLoc) => {
    setLocationFilter(nextLoc);
    if (activeTab === "opportunities") {
      fetchTabData("opportunities", nextLoc);
    }
  };

  const fetchOverview = async () => {
    try {
      const res = await axios.get(`${API}/intelligence/overview`);
      setOverview(res.data);
      if (res.data?.freshness) setFreshness(res.data.freshness);
      if (res.data?.geographic_summary) setGeoSummary(res.data.geographic_summary);
    } catch {
      // Non-fatal; individual tabs still load
    }
  };

  const fetchTabData = async (tab, locOverride) => {
    setLoading(true);
    setError("");
    const activeLoc = locOverride || locationFilter || "default";
    try {
      if (tab === "skills") {
        const [trendRes, catRes] = await Promise.all([
          axios.get(`${API}/intelligence/trending-skills`, { params: { limit: 60 } }),
          axios.get(`${API}/jigyasa/skills`),
        ]);
        setTrendingSkills(trendRes.data?.items || []);
        setCatalogSkills(catRes.data?.skills || []);
        if (trendRes.data?.freshness) setFreshness(trendRes.data.freshness);
      } else if (tab === "opportunities") {
        const res = await axios.get(`${API}/intelligence/opportunities`, {
          params: { limit: 60, location_filter: activeLoc },
        });
        setOpportunities(res.data?.items || []);
        if (res.data?.geo_summary) setGeoSummary(res.data.geo_summary);
        setOppFeedNotice(res.data?.feed_notice || "");
      } else if (tab === "jobs") {
        const [rolesRes, jobsRes] = await Promise.all([
          axios.get(`${API}/intelligence/roles`, { params: { limit: 50 } }),
          axios.get(`${API}/jigyasa/jobs`),
        ]);
        setEmergingRoles(rolesRes.data?.items || []);
        setCatalogJobs(jobsRes.data?.jobs || []);
      } else if (tab === "resources") {
        const res = await axios.get(`${API}/intelligence/resources`, { params: { limit: 60 } });
        setLearningResources(res.data?.items || []);
      } else if (tab === "colleges") {
        const res = await axios.get(`${API}/jigyasa/colleges`);
        setColleges(res.data?.colleges || []);
      }
    } catch (err) {
      setError(formatApiError(err, "Unable to load career intelligence data."));
    } finally {
      setLoading(false);
    }
  };

  // Derived filter options
  const skillCategories = useMemo(() => {
    const cats = new Set(trendingSkills.map((s) => s.category).filter(Boolean));
    return ["all", ...Array.from(cats).slice(0, 8)];
  }, [trendingSkills]);

  const oppIndustries = useMemo(() => {
    const inds = new Set(opportunities.map((o) => o.industry).filter(Boolean));
    return ["all", ...Array.from(inds).slice(0, 8)];
  }, [opportunities]);

  // Filtered Views
  const filteredTrendingSkills = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return trendingSkills.filter((s) => {
      const matchesQ =
        !q ||
        s.skill_name?.toLowerCase().includes(q) ||
        s.category?.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === "all" ||
        (s.trend_status || "").toLowerCase() === statusFilter.toLowerCase();
      const matchesCat =
        industryFilter === "all" ||
        (s.category || "").toLowerCase() === industryFilter.toLowerCase();
      return matchesQ && matchesStatus && matchesCat;
    });
  }, [trendingSkills, searchTerm, statusFilter, industryFilter]);

  const filteredCatalogSkills = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const seenNames = new Set(trendingSkills.map((t) => t.skill_name?.toLowerCase()));
    return catalogSkills.filter((s) => {
      if (seenNames.has(s.skill_name?.toLowerCase())) return false;
      const matchesQ =
        !q ||
        s.skill_name?.toLowerCase().includes(q) ||
        s.category?.toLowerCase().includes(q) ||
        s.description?.toLowerCase().includes(q);
      return matchesQ;
    });
  }, [catalogSkills, trendingSkills, searchTerm]);

  const filteredOpportunities = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const daysNum = parseInt(daysFilter, 10) || 30;
    const cutoff = Date.now() - daysNum * 86400000;
    return opportunities.filter((o) => {
      const matchesQ =
        !q ||
        o.title?.toLowerCase().includes(q) ||
        o.organization?.toLowerCase().includes(q) ||
        o.location?.toLowerCase().includes(q) ||
        (o.required_skills || []).some((sk) => sk.toLowerCase().includes(q));
      const matchesInd =
        industryFilter === "all" || (o.industry || "").toLowerCase() === industryFilter.toLowerCase();
      const matchesExp =
        experienceFilter === "all" ||
        (o.experience_level || "").toLowerCase() === experienceFilter.toLowerCase();
      const matchesType =
        jobTypeFilter === "all" || (o.job_type || "").toLowerCase().includes(jobTypeFilter.toLowerCase());
      const matchesMode =
        workModeFilter === "all" || (o.work_mode || "").toLowerCase() === workModeFilter.toLowerCase();
      const pubTs = o.published_at ? new Date(o.published_at).getTime() : 0;
      const matchesTime = !pubTs || pubTs >= cutoff;
      return matchesQ && matchesInd && matchesExp && matchesType && matchesMode && matchesTime;
    });
  }, [opportunities, searchTerm, industryFilter, experienceFilter, jobTypeFilter, workModeFilter, daysFilter]);

  const filteredRoles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return emergingRoles.filter((r) => {
      const matchesQ =
        !q ||
        r.role_name?.toLowerCase().includes(q) ||
        r.industry?.toLowerCase().includes(q) ||
        (r.required_skills || []).some((sk) => sk.toLowerCase().includes(q));
      const matchesExp =
        experienceFilter === "all" ||
        (r.experience_level || "").toLowerCase() === experienceFilter.toLowerCase();
      return matchesQ && matchesExp;
    });
  }, [emergingRoles, searchTerm, experienceFilter]);

  const filteredCatalogJobs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return catalogJobs.filter((j) => {
      const matchesQ =
        !q ||
        j.job_title?.toLowerCase().includes(q) ||
        j.category?.toLowerCase().includes(q) ||
        (j.skills_required || []).some((sk) => sk.toLowerCase().includes(q));
      const matchesDemand =
        statusFilter === "all" ||
        (j.demand_level || "").toLowerCase() === statusFilter.toLowerCase();
      return matchesQ && matchesDemand;
    });
  }, [catalogJobs, searchTerm, statusFilter]);

  const filteredResources = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return learningResources.filter((r) => {
      const matchesQ =
        !q ||
        r.title?.toLowerCase().includes(q) ||
        r.provider?.toLowerCase().includes(q) ||
        (r.skills_covered || []).some((sk) => sk.toLowerCase().includes(q));
      const matchesType =
        statusFilter === "all" ||
        (r.resource_type || "").toLowerCase().includes(statusFilter.toLowerCase());
      const matchesFree = !freeOnlyFilter || r.is_free === true;
      return matchesQ && matchesType && matchesFree;
    });
  }, [learningResources, searchTerm, statusFilter, freeOnlyFilter]);

  const filteredColleges = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return colleges.filter((c) => {
      const matchesQ =
        !q ||
        c.course_name?.toLowerCase().includes(q) ||
        c.institution?.toLowerCase().includes(q) ||
        c.type?.toLowerCase().includes(q);
      const matchesMode =
        statusFilter === "all" ||
        c.mode?.toLowerCase().includes(statusFilter.toLowerCase());
      return matchesQ && matchesMode;
    });
  }, [colleges, searchTerm, statusFilter]);

  const wrapperClass = user ? "space-y-6" : "container-shell py-8 space-y-6";

  const highlights = overview?.highlights || [];

  return (
    <div className={wrapperClass} data-testid="jigyasa-page">
      <PageHeader
        eyebrow="Jigyasa • Live Career Discovery"
        title="JIGYASA"
        subtitle="Explore market-backed skill trends, validated job openings, emerging roles, and verified learning pathways."
        icon={Compass}
      />

      {/* Freshness & Source Coverage Notice */}
      <FreshnessBanner freshness={freshness} />

      {/* Career Intelligence Highlights */}
      {highlights.length > 0 && (
        <section
          aria-label="Career intelligence highlights"
          className="surface-card p-5 space-y-3"
          data-testid="jigyasa-highlights"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0D7377]">
                Market Signals
              </span>
              <h2 className="font-display text-lg font-bold text-[#021227]">
                Career Intelligence Highlights
              </h2>
            </div>
            <span className="text-xs text-[#667477]">
              Backed by {overview?.summary?.active_opportunities_count ?? 0} active listings &amp;{" "}
              {overview?.summary?.trending_skills_count ?? 0} scored skills
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {highlights.slice(0, 3).map((hl) => (
              <article
                key={hl.signal_id}
                className="flex flex-col justify-between rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge variant="teal" icon={TrendingUp}>
                      {(hl.signal_type || "signal").replace(/_/g, " ")}
                    </StatusBadge>
                    <span className="text-[11px] text-[#667477]">{hl.source_name}</span>
                  </div>
                  <h3 className="mt-2 font-sans text-sm font-semibold text-[#021227]">
                    {hl.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-[#667477]">{hl.summary}</p>
                </div>
                {hl.original_url && isSafeHttpUrl(hl.original_url) && (
                  <a
                    href={hl.original_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0D7377] hover:underline"
                  >
                    <span>Source reference</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Search, Filters & Tabs */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667477]"
              aria-hidden="true"
            />
            <Input
              type="text"
              placeholder="Search trending skills, live jobs, roles, providers, or institutions..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-11 bg-[#FAF8F3] pl-10 pr-10 border-[#E1E5E2]"
              data-testid="search-input"
              aria-label="Search career intelligence catalog"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#667477] hover:bg-[#DCE9E6]/60"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Contextual Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === "skills" && (
              <>
                {["all", "Growing", "Emerging", "Stable", "Insufficient data"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                      statusFilter === st
                        ? "border-[#0D7377] bg-[#0D7377] text-white"
                        : "border-[#E1E5E2] bg-[#FAF8F3] text-[#021227] hover:border-[#B7D3CE] hover:bg-[#DCE9E6]/60"
                    )}
                  >
                    {st === "all" ? "All Trends" : st}
                  </button>
                ))}
                <select
                  aria-label="Filter skills by category"
                  value={industryFilter}
                  onChange={(e) => setIndustryFilter(e.target.value)}
                  className="h-8 rounded-lg border border-[#E1E5E2] bg-[#FAF8F3] px-2.5 text-xs font-medium text-[#021227]"
                >
                  {skillCategories.map((c) => (
                    <option key={c} value={c}>
                      {c === "all" ? "All Categories" : c}
                    </option>
                  ))}
                </select>
              </>
            )}

            {activeTab === "opportunities" && (
              <>
                <select
                  aria-label="Filter opportunities by industry"
                  value={industryFilter}
                  onChange={(e) => setIndustryFilter(e.target.value)}
                  className="h-9 rounded-lg border border-[#E1E5E2] bg-[#FAF8F3] px-2.5 text-xs font-medium text-[#021227]"
                >
                  {oppIndustries.map((ind) => (
                    <option key={ind} value={ind}>
                      {ind === "all" ? "All Industries" : ind}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter opportunities by experience level"
                  value={experienceFilter}
                  onChange={(e) => setExperienceFilter(e.target.value)}
                  className="h-9 rounded-lg border border-[#E1E5E2] bg-[#FAF8F3] px-2.5 text-xs font-medium text-[#021227]"
                >
                  <option value="all">All Levels</option>
                  <option value="Entry">Entry</option>
                  <option value="Mid">Mid</option>
                  <option value="Senior">Senior</option>
                  <option value="Lead">Lead</option>
                </select>
                <select
                  aria-label="Filter opportunities by work mode"
                  value={workModeFilter}
                  onChange={(e) => setWorkModeFilter(e.target.value)}
                  className="h-9 rounded-lg border border-[#E1E5E2] bg-[#FAF8F3] px-2.5 text-xs font-medium text-[#021227]"
                >
                  <option value="all">All Modes</option>
                  <option value="Onsite">Onsite</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Remote">Remote (India)</option>
                </select>
                <select
                  aria-label="Filter opportunities by job type"
                  value={jobTypeFilter}
                  onChange={(e) => setJobTypeFilter(e.target.value)}
                  className="h-9 rounded-lg border border-[#E1E5E2] bg-[#FAF8F3] px-2.5 text-xs font-medium text-[#021227]"
                >
                  <option value="all">All Job Types</option>
                  <option value="Full">Full-time</option>
                  <option value="Contract">Contract</option>
                  <option value="Intern">Internship</option>
                </select>
                <select
                  aria-label="Filter opportunities by time window"
                  value={daysFilter}
                  onChange={(e) => setDaysFilter(e.target.value)}
                  className="h-9 rounded-lg border border-[#E1E5E2] bg-[#FAF8F3] px-2.5 text-xs font-medium text-[#021227]"
                >
                  <option value="7">Last 7 days</option>
                  <option value="14">Last 14 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="45">Last 45 days</option>
                </select>
              </>
            )}

            {activeTab === "jobs" && (
              <>
                {["all", "High", "Medium"].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setStatusFilter(d)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                      statusFilter === d
                        ? "border-[#0D7377] bg-[#0D7377] text-white"
                        : "border-[#E1E5E2] bg-[#FAF8F3] text-[#021227]"
                    )}
                  >
                    {d === "all" ? "All Demand" : `${d} Demand`}
                  </button>
                ))}
              </>
            )}

            {activeTab === "resources" && (
              <>
                {["all", "Learning Path", "Certification"].map((rt) => (
                  <button
                    key={rt}
                    type="button"
                    onClick={() => setStatusFilter(rt)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                      statusFilter === rt
                        ? "border-[#0D7377] bg-[#0D7377] text-white"
                        : "border-[#E1E5E2] bg-[#FAF8F3] text-[#021227]"
                    )}
                  >
                    {rt === "all" ? "All Types" : rt}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setFreeOnlyFilter((prev) => !prev)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                    freeOnlyFilter
                      ? "border-[#0D7377] bg-[#DCE9E6] text-[#0D7377]"
                      : "border-[#E1E5E2] bg-[#FAF8F3] text-[#021227]"
                  )}
                >
                  Verified Free Only
                </button>
              </>
            )}

            {activeTab === "colleges" && (
              <>
                {["all", "online", "offline"].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setStatusFilter(m)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-semibold capitalize transition-colors",
                      statusFilter === m
                        ? "border-[#0D7377] bg-[#0D7377] text-white"
                        : "border-[#E1E5E2] bg-[#FAF8F3] text-[#021227]"
                    )}
                  >
                    {m === "all" ? "All Modes" : m}
                  </button>
                ))}
              </>
            )}
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="overflow-x-auto pb-1">
            <TabsList
              className="inline-flex h-auto w-max min-w-full flex-nowrap gap-1.5 rounded-xl border border-[#E1E5E2] bg-[#F5F2EA] p-1.5 sm:w-auto sm:min-w-0"
              data-testid="jigyasa-tabs"
            >
              <TabsTrigger
                value="skills"
                data-testid="tab-skills"
                className="shrink-0 gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
              >
                <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Trending Skills</span>
              </TabsTrigger>
              <TabsTrigger
                value="opportunities"
                data-testid="tab-opportunities"
                className="shrink-0 gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
              >
                <Briefcase className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Career Opportunities</span>
              </TabsTrigger>
              <TabsTrigger
                value="jobs"
                data-testid="tab-jobs"
                className="shrink-0 gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
              >
                <TrendingUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Roles &amp; Career Paths</span>
              </TabsTrigger>
              <TabsTrigger
                value="resources"
                data-testid="tab-resources"
                className="shrink-0 gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
              >
                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Learning Resources</span>
              </TabsTrigger>
              <TabsTrigger
                value="colleges"
                data-testid="tab-colleges"
                className="shrink-0 gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
              >
                <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Colleges &amp; Degrees</span>
              </TabsTrigger>
            </TabsList>
          </div>

          {/* TAB 1: TRENDING SKILLS (LIVE CIE + CATALOG) */}
          <TabsContent value="skills" data-testid="skills-content" className="mt-6 space-y-6">
            {loading ? (
              <LoadingState cards={6} columns={3} label="Loading trending skills" />
            ) : error ? (
              <ErrorState message={error} onRetry={() => fetchTabData("skills")} />
            ) : filteredTrendingSkills.length === 0 && filteredCatalogSkills.length === 0 ? (
              <EmptyState
                icon={Award}
                title="No matching skills found"
                description="Try clearing your search or selecting another trend filter."
              />
            ) : (
              <>
                {filteredTrendingSkills.length > 0 && (
                  <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                    {filteredTrendingSkills.map((skill) => {
                      const hasScore = skill.current_score !== null && skill.current_score !== undefined;
                      const sources = skill.source_attribution || [];
                      return (
                        <article
                          key={skill.skill_id}
                          data-testid={`skill-card-${skill.skill_id}`}
                          className="surface-card surface-interactive flex flex-col justify-between p-5"
                        >
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <StatusBadge variant="navy">{skill.category}</StatusBadge>
                              <TrendStatusBadge status={skill.trend_status} />
                            </div>

                            <h2 className="mt-3 font-display text-lg font-bold text-[#021227]">
                              <button
                                type="button"
                                onClick={() => navigate(`/jigyasa/skill/${skill.skill_id}`)}
                                className="text-left hover:text-[#0D7377] focus-visible:underline"
                              >
                                {skill.skill_name}
                              </button>
                            </h2>

                            <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[#FAF8F3] p-3 text-xs">
                              <div>
                                <span className="text-[11px] text-[#667477]">Trend Score</span>
                                <p className="font-bold text-[#021227] tabular-nums">
                                  {hasScore ? `${skill.current_score} / 100` : "Pending evidence"}
                                </p>
                              </div>
                              <div>
                                <span className="text-[11px] text-[#667477]">Movement</span>
                                <p className="font-bold text-[#021227] tabular-nums">
                                  {skill.growth_rate !== null && skill.growth_rate !== undefined
                                    ? `${skill.growth_rate > 0 ? "+" : ""}${skill.growth_rate}%`
                                    : "Baseline window"}
                                </p>
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#667477]">
                              <span className="font-medium text-[#021227]">
                                {skill.confidence_level}
                              </span>
                              <span>
                                {skill.demand_signals?.job_mentions ?? 0} job mentions •{" "}
                                {sources.length} {sources.length === 1 ? "source" : "sources"}
                              </span>
                            </div>
                          </div>

                          <div className="mt-4 flex items-center justify-between border-t border-[#E1E5E2] pt-3 text-xs">
                            <span className="text-[11px] text-[#667477] truncate">
                              {formatIntelligenceTimestamp(skill.last_updated)}
                            </span>
                            <button
                              type="button"
                              onClick={() => navigate(`/jigyasa/skill/${skill.skill_id}`)}
                              className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0D7377] hover:underline"
                            >
                              <span>Inspect</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}

                {filteredCatalogSkills.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <h3 className="font-display text-lg font-bold text-[#021227]">
                      Catalog Foundational Skills
                    </h3>
                    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                      {filteredCatalogSkills.map((skill) => (
                        <article
                          key={skill.skill_id}
                          onClick={() => navigate(`/jigyasa/skill/${skill.skill_id}`)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              navigate(`/jigyasa/skill/${skill.skill_id}`);
                            }
                          }}
                          data-testid={`catalog-skill-card-${skill.skill_id}`}
                          className="surface-card surface-interactive flex cursor-pointer flex-col justify-between p-5"
                        >
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <StatusBadge variant="navy">{skill.category}</StatusBadge>
                              <StatusBadge variant="neutral">{skill.difficulty_level}</StatusBadge>
                            </div>
                            <h4 className="mt-3 font-display text-lg font-bold text-[#021227]">
                              {skill.skill_name}
                            </h4>
                            <p className="mt-1.5 line-clamp-2 text-sm text-[#667477]">
                              {skill.description}
                            </p>
                          </div>
                          <div className="mt-4 flex items-center justify-between border-t border-[#E1E5E2] pt-3 text-xs">
                            <span className="inline-flex items-center gap-1.5 text-[#667477]">
                              <Clock className="h-3.5 w-3.5 text-[#0D7377]" aria-hidden="true" />
                              {skill.avg_learning_duration}
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold text-[#0D7377]">
                              Explore <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </TabsContent>

          {/* TAB 2: LIVE VALIDATED OPPORTUNITIES */}
          <TabsContent value="opportunities" data-testid="opportunities-content" className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter opportunities by Indian market location">
              {[
                { id: "default", label: "Primary Cities", count: geoSummary?.tier_1_total },
                { id: "pune", label: "Pune", count: geoSummary?.pune },
                { id: "bengaluru", label: "Bengaluru", count: geoSummary?.bengaluru },
                { id: "mumbai", label: "Mumbai", count: geoSummary?.mumbai },
                {
                  id: "maharashtra",
                  label: "Maharashtra",
                  count:
                    geoSummary
                      ? (geoSummary.pune || 0) + (geoSummary.mumbai || 0) + (geoSummary.maharashtra_other || 0)
                      : undefined,
                },
                { id: "all_india", label: "All India", count: geoSummary?.india_eligible_total },
                { id: "remote_india", label: "Remote (India)", count: geoSummary?.remote_india },
              ].map((locOpt) => (
                <button
                  key={locOpt.id}
                  type="button"
                  data-testid={`loc-filter-${locOpt.id}`}
                  onClick={() => handleLocationFilterChange(locOpt.id)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                    locationFilter === locOpt.id
                      ? "border-[#0D7377] bg-[#0D7377] text-white"
                      : "border-[#E1E5E2] bg-white text-[#021227] hover:border-[#0D7377]"
                  )}
                >
                  {locOpt.label}
                  {typeof locOpt.count === "number" ? ` (${locOpt.count})` : ""}
                </button>
              ))}
            </div>

            {oppFeedNotice && (
              <div className="rounded-lg border border-[#0D7377]/20 bg-[#DCE9E6]/60 px-3.5 py-2 text-xs text-[#021227]">
                {oppFeedNotice}
              </div>
            )}

            {loading ? (
              <LoadingState cards={6} columns={3} label="Loading verified job opportunities" />
            ) : error ? (
              <ErrorState message={error} onRetry={() => fetchTabData("opportunities", locationFilter)} />
            ) : filteredOpportunities.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No live opportunities match your filters"
                description="Try switching to All India or Remote (India), or broadening your skill and industry filters."
              />
            ) : (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredOpportunities.map((opp) => {
                  const workModeLabel =
                    opp.work_mode === "Remote" && opp.india_eligible
                      ? "Remote (India-Eligible)"
                      : opp.work_mode && opp.work_mode !== "Unspecified"
                        ? opp.work_mode
                        : opp.job_type;
                  const cityDisplay = opp.city || opp.location;
                  return (
                    <article
                      key={opp.opportunity_id}
                      data-testid={`opportunity-card-${opp.opportunity_id}`}
                      className="surface-card flex flex-col justify-between p-5"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <StatusBadge variant="teal">{opp.industry}</StatusBadge>
                          <StatusBadge variant={opp.work_mode === "Remote" ? "navy" : "neutral"}>
                            {workModeLabel}
                          </StatusBadge>
                        </div>
                        <h2 className="mt-3 font-display text-lg font-bold text-[#021227]">
                          {opp.title}
                        </h2>
                        <p className="mt-1 text-sm font-medium text-[#0D7377]">
                          {opp.organization}
                        </p>

                        <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-[#667477]">
                          <span className="inline-flex items-center gap-1 font-medium text-[#021227]">
                            <MapPin className="h-3.5 w-3.5 text-[#0D7377]" aria-hidden="true" />
                            {cityDisplay}
                          </span>
                          {opp.state && opp.state !== cityDisplay && (
                            <span>• {opp.state}</span>
                          )}
                          {opp.experience_level && opp.experience_level !== "Unspecified" && (
                            <span>• {opp.experience_level}</span>
                          )}
                        </div>

                        {opp.required_skills?.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {opp.required_skills.slice(0, 4).map((sk) => (
                              <StatusBadge key={sk} variant="neutral">
                                {sk}
                              </StatusBadge>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#E1E5E2] pt-3.5 text-xs">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#021227]">{opp.source_name}</p>
                          <p className="text-[11px] text-[#667477]">
                            {formatIntelligenceTimestamp(opp.published_at)}
                          </p>
                        </div>
                        {isSafeHttpUrl(opp.original_url) && (
                          <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="shrink-0 border-[#0D7377] text-[#0D7377] hover:bg-[#0D7377] hover:text-white"
                          >
                            <a
                              href={opp.original_url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <span>Apply</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* TAB 3: EMERGING ROLES & CATALOG CAREER PATHS */}
          <TabsContent value="jobs" data-testid="jobs-content" className="mt-6 space-y-6">
            {loading ? (
              <LoadingState cards={6} columns={3} label="Loading career roles" />
            ) : error ? (
              <ErrorState message={error} onRetry={() => fetchTabData("jobs")} />
            ) : (
              <>
                {filteredRoles.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-lg font-bold text-[#021227]">
                        Live Roles Detected in Market Feeds
                      </h2>
                      <span className="text-xs text-[#667477]">
                        Aggregated from active opportunities
                      </span>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {filteredRoles.slice(0, 9).map((role) => (
                        <article
                          key={role.role_id}
                          className="surface-card flex flex-col justify-between p-5"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <StatusBadge variant="navy">{role.industry}</StatusBadge>
                              <StatusBadge variant="teal">
                                {role.opportunity_count} {role.opportunity_count === 1 ? "listing" : "listings"}
                              </StatusBadge>
                            </div>
                            <h3 className="mt-3 font-display text-lg font-bold text-[#021227]">
                              {role.role_name}
                            </h3>
                            <p className="mt-1 text-xs text-[#667477]">
                              Experience: {role.experience_level}
                              {role.top_cities?.length > 0 ? ` • ${role.top_cities.slice(0, 3).join(", ")}` : ""}
                            </p>
                            {role.required_skills?.length > 0 && (
                              <div className="mt-3 flex flex-wrap gap-1.5">
                                {role.required_skills.slice(0, 4).map((sk) => (
                                  <StatusBadge key={sk} variant="neutral">
                                    {sk}
                                  </StatusBadge>
                                ))}
                              </div>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <h2 className="font-display text-lg font-bold text-[#021227]">
                    Sankalp Curated Career Roadmaps &amp; Benchmarks
                  </h2>
                  {filteredCatalogJobs.length === 0 ? (
                    <EmptyState
                      icon={Briefcase}
                      title="No matching career roles found"
                      description="Try searching by job title, domain, or skill."
                    />
                  ) : (
                    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                      {filteredCatalogJobs.map((job) => (
                        <article
                          key={job.job_id}
                          onClick={() => navigate(`/jigyasa/job/${job.job_id}`)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              navigate(`/jigyasa/job/${job.job_id}`);
                            }
                          }}
                          role="button"
                          tabIndex={0}
                          data-testid={`job-card-${job.job_id}`}
                          className="surface-card surface-interactive flex cursor-pointer flex-col justify-between p-5"
                        >
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <StatusBadge variant={job.demand_level === "High" ? "teal" : "neutral"}>
                                {job.demand_level} Demand
                              </StatusBadge>
                              <span className="text-sm font-bold text-[#021227] tabular-nums">
                                ₹{(job.avg_salary / 100000).toFixed(1)}L/yr
                              </span>
                            </div>
                            <h3 className="mt-3 font-display text-lg font-bold text-[#021227]">
                              {job.job_title}
                            </h3>
                            <p className="mt-1 text-sm text-[#667477]">{job.category}</p>
                          </div>

                          <div className="mt-5 flex items-center justify-between border-t border-[#E1E5E2] pt-3.5 text-xs text-[#667477]">
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0D7377]" aria-hidden="true" />
                              {job.city?.slice(0, 2).join(", ") || "Flexible"}
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0D7377]">
                              Role Details <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </TabsContent>

          {/* TAB 4: VERIFIED LEARNING RESOURCES */}
          <TabsContent value="resources" data-testid="resources-content" className="mt-6">
            {loading ? (
              <LoadingState cards={6} columns={3} label="Loading verified learning resources" />
            ) : error ? (
              <ErrorState message={error} onRetry={() => fetchTabData("resources")} />
            ) : filteredResources.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No matching learning resources"
                description="Learning resources populate from official catalog APIs during ingestion runs."
              />
            ) : (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredResources.map((res) => (
                  <article
                    key={res.resource_id}
                    className="surface-card flex flex-col justify-between p-5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge variant="navy">{res.resource_type}</StatusBadge>
                        {res.cost_information && (
                          <StatusBadge variant={res.is_free ? "teal" : "neutral"}>
                            {res.cost_information}
                          </StatusBadge>
                        )}
                      </div>
                      <h2 className="mt-3 font-display text-lg font-bold text-[#021227]">
                        {res.title}
                      </h2>
                      <p className="mt-1 text-sm text-[#667477]">{res.provider}</p>
                      {res.skills_covered?.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {res.skills_covered.slice(0, 4).map((sk) => (
                            <StatusBadge key={sk} variant="neutral">
                              {sk}
                            </StatusBadge>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#E1E5E2] pt-3.5 text-xs">
                      <span className="text-[11px] text-[#667477]">
                        Verified {formatIntelligenceTimestamp(res.last_verified)}
                      </span>
                      {isSafeHttpUrl(res.original_url) && (
                        <a
                          href={res.original_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0D7377] hover:underline"
                        >
                          <span>Open Resource</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </TabsContent>

          {/* TAB 5: COLLEGES & DEGREES (PRESERVED) */}
          <TabsContent value="colleges" data-testid="colleges-content" className="mt-6">
            {loading ? (
              <LoadingState cards={6} columns={3} label="Loading colleges and courses" />
            ) : error ? (
              <ErrorState message={error} onRetry={() => fetchTabData("colleges")} />
            ) : filteredColleges.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No matching courses or colleges"
                description="Try adjusting your search keywords or clearing the mode filter."
                action={
                  <Button
                    variant="outline"
                    className="border-[#021227] text-[#021227]"
                    onClick={() => {
                      setSearchTerm("");
                      setStatusFilter("all");
                    }}
                  >
                    Reset Filters
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredColleges.map((college) => (
                  <article
                    key={college.course_id}
                    onClick={() => navigate(`/jigyasa/college/${college.course_id}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate(`/jigyasa/college/${college.course_id}`);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    data-testid={`college-card-${college.course_id}`}
                    className="surface-card surface-interactive flex cursor-pointer flex-col justify-between p-5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge variant="navy">{college.type}</StatusBadge>
                        <StatusBadge variant="teal">{college.mode}</StatusBadge>
                      </div>
                      <h2 className="mt-3 font-display text-lg font-bold text-[#021227]">
                        {college.course_name}
                      </h2>
                      <p className="mt-1 text-sm text-[#667477]">{college.institution}</p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-[#E1E5E2] pt-3.5 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[#667477]">
                        <Clock className="h-3.5 w-3.5 text-[#0D7377]" aria-hidden="true" />
                        {college.duration}
                      </span>
                      <span className="font-semibold text-[#021227] tabular-nums">
                        ₹{college.fees?.toLocaleString() || "0"}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Jigyasa;
