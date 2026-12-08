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
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { API } from "../lib/api";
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
} from "@/components/ds";
import { cn } from "@/lib/utils";

const Jigyasa = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [colleges, setColleges] = useState([]);
  const [skills, setSkills] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("colleges");
  const [subFilter, setSubFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setSubFilter("all");
    fetchData();
  }, [activeTab]);

  const fetchData = async () => {
    setLoading(true);
    setError("");
    try {
      if (activeTab === "colleges") {
        const res = await axios.get(`${API}/jigyasa/colleges`);
        setColleges(res.data.colleges || []);
      } else if (activeTab === "skills") {
        const res = await axios.get(`${API}/jigyasa/skills`);
        setSkills(res.data.skills || []);
      } else if (activeTab === "jobs") {
        const res = await axios.get(`${API}/jigyasa/jobs`);
        setJobs(res.data.jobs || []);
      }
    } catch (err) {
      setError(formatApiError(err, "Unable to load catalog items."));
    } finally {
      setLoading(false);
    }
  };

  const filteredColleges = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return colleges.filter((c) => {
      const matchesSearch =
        !q ||
        c.course_name?.toLowerCase().includes(q) ||
        c.institution?.toLowerCase().includes(q) ||
        c.type?.toLowerCase().includes(q);
      const matchesMode =
        subFilter === "all" ||
        c.mode?.toLowerCase().includes(subFilter.toLowerCase());
      return matchesSearch && matchesMode;
    });
  }, [colleges, searchTerm, subFilter]);

  const filteredSkills = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return skills.filter((s) => {
      const matchesSearch =
        !q ||
        s.skill_name?.toLowerCase().includes(q) ||
        s.category?.toLowerCase().includes(q) ||
        s.description?.toLowerCase().includes(q);
      const matchesDifficulty =
        subFilter === "all" ||
        s.difficulty_level?.toLowerCase() === subFilter.toLowerCase();
      return matchesSearch && matchesDifficulty;
    });
  }, [skills, searchTerm, subFilter]);

  const filteredJobs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return jobs.filter((j) => {
      const matchesSearch =
        !q ||
        j.job_title?.toLowerCase().includes(q) ||
        j.category?.toLowerCase().includes(q) ||
        (j.skills_required || []).some((sk) => sk.toLowerCase().includes(q));
      const matchesDemand =
        subFilter === "all" ||
        j.demand_level?.toLowerCase() === subFilter.toLowerCase();
      return matchesSearch && matchesDemand;
    });
  }, [jobs, searchTerm, subFilter]);

  const filterOptions =
    activeTab === "colleges"
      ? ["all", "online", "offline"]
      : activeTab === "skills"
      ? ["all", "beginner", "intermediate", "advanced"]
      : ["all", "high", "medium"];

  const wrapperClass = user
    ? "space-y-6"
    : "container-shell py-8 space-y-6";

  return (
    <div className={wrapperClass} data-testid="jigyasa-page">
      <PageHeader
        eyebrow="Jigyasa • Discovery Catalog"
        title="JIGYASA"
        subtitle="Discover trending skills, courses, institutions, and job roles tailored to emerging career paths."
        icon={Compass}
      />

      {/* Search & Filter Controls */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667477]"
              aria-hidden="true"
            />
            <Input
              type="text"
              placeholder="Search colleges, courses, skills, or job roles..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-11 bg-[#FAF8F3] pl-10 pr-10 border-[#E1E5E2]"
              data-testid="search-input"
              aria-label="Search colleges, skills, or jobs"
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

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter items">
            {filterOptions.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setSubFilter(opt)}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors",
                  subFilter === opt
                    ? "border-[#0D7377] bg-[#0D7377] text-white"
                    : "border-[#E1E5E2] bg-[#FAF8F3] text-[#021227] hover:border-[#B7D3CE] hover:bg-[#DCE9E6]/60 hover:text-[#0D7377]"
                )}
              >
                {opt === "all" ? "All" : opt}
              </button>
            ))}
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList
            className="grid h-auto w-full grid-cols-3 gap-1.5 rounded-xl border border-[#E1E5E2] bg-[#F5F2EA] p-1.5 sm:inline-flex sm:w-auto"
            data-testid="jigyasa-tabs"
          >
            <TabsTrigger
              value="colleges"
              data-testid="tab-colleges"
              className="gap-2 rounded-lg px-4 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
            >
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Colleges &amp; Courses</span>
            </TabsTrigger>
            <TabsTrigger
              value="skills"
              data-testid="tab-skills"
              className="gap-2 rounded-lg px-4 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
            >
              <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Skills</span>
            </TabsTrigger>
            <TabsTrigger
              value="jobs"
              data-testid="tab-jobs"
              className="gap-2 rounded-lg px-4 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
            >
              <Briefcase className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Jobs &amp; Careers</span>
            </TabsTrigger>
          </TabsList>

          {/* COLLEGES & COURSES */}
          <TabsContent value="colleges" data-testid="colleges-content" className="mt-6">
            {loading ? (
              <LoadingState cards={6} columns={3} label="Loading colleges and courses" />
            ) : error ? (
              <ErrorState message={error} onRetry={fetchData} />
            ) : filteredColleges.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No matching courses or colleges"
                description="Try adjusting your search keywords or clearing the mode filter."
                action={
                  <Button
                    variant="outline"
                    className="border-[#021227] text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
                    onClick={() => {
                      setSearchTerm("");
                      setSubFilter("all");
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

          {/* SKILLS */}
          <TabsContent value="skills" data-testid="skills-content" className="mt-6">
            {loading ? (
              <LoadingState cards={6} columns={3} label="Loading skills" />
            ) : error ? (
              <ErrorState message={error} onRetry={fetchData} />
            ) : filteredSkills.length === 0 ? (
              <EmptyState
                icon={Award}
                title="No matching skills found"
                description="Try another search keyword or difficulty level."
              />
            ) : (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredSkills.map((skill) => (
                  <article
                    key={skill.skill_id}
                    onClick={() => navigate(`/jigyasa/skill/${skill.skill_id}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate(`/jigyasa/skill/${skill.skill_id}`);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    data-testid={`skill-card-${skill.skill_id}`}
                    className="surface-card surface-interactive flex cursor-pointer flex-col justify-between p-5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge variant="navy">{skill.category}</StatusBadge>
                        <StatusBadge
                          variant={
                            skill.difficulty_level === "Beginner"
                              ? "teal"
                              : skill.difficulty_level === "Advanced"
                              ? "navy"
                              : "neutral"
                          }
                        >
                          {skill.difficulty_level}
                        </StatusBadge>
                      </div>
                      <h2 className="mt-3 font-display text-lg font-bold text-[#021227]">
                        {skill.skill_name}
                      </h2>
                      <p className="mt-1.5 line-clamp-2 text-sm text-[#667477]">
                        {skill.description}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-[#E1E5E2] pt-3.5 text-xs">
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
            )}
          </TabsContent>

          {/* JOBS & CAREERS */}
          <TabsContent value="jobs" data-testid="jobs-content" className="mt-6">
            {loading ? (
              <LoadingState cards={6} columns={3} label="Loading jobs and careers" />
            ) : error ? (
              <ErrorState message={error} onRetry={fetchData} />
            ) : filteredJobs.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No matching career roles found"
                description="Try searching by job title, domain, or skill."
              />
            ) : (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredJobs.map((job) => (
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
                      <h2 className="mt-3 font-display text-lg font-bold text-[#021227]">
                        {job.job_title}
                      </h2>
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
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Jigyasa;
