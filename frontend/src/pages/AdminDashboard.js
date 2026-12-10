import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAdminAuth } from "../context/AdminAuthContext";
import axios from "axios";
import {
  Shield,
  Users,
  BookOpen,
  Briefcase,
  Award,
  LogOut,
  Plus,
  Edit,
  Trash2,
  RefreshCw,
  Database,
  Activity,
} from "lucide-react";
import { API } from "../lib/api";
import { formatApiError } from "../lib/errors";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  BrandMark,
  StatCard,
  StatusBadge,
  LoadingState,
  FreshnessBanner,
  formatIntelligenceTimestamp,
} from "@/components/ds";

const AdminDashboard = () => {
  const { admin, adminLogout } = useAdminAuth();
  const navigate = useNavigate();

  const [statistics, setStatistics] = useState(null);
  const [colleges, setColleges] = useState([]);
  const [skills, setSkills] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [courses, setCourses] = useState([]);
  const [syncHistory, setSyncHistory] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [cieStatus, setCieStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [refreshingCie, setRefreshingCie] = useState(false);
  const [migrating, setMigrating] = useState(false);

  const [activeTab, setActiveTab] = useState("statistics");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter] = useState("all");

  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [skillModalOpen, setSkillModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  const [jobForm, setJobForm] = useState({
    job_title: "",
    category: "",
    avg_salary: 600000,
    demand_level: "High",
    skills_required: "",
    city: "Mumbai, Pune",
    entry_requirements: "",
    career_path_summary: "",
    duration_to_employable: "4-6 months",
  });

  const [skillForm, setSkillForm] = useState({
    skill_name: "",
    category: "",
    difficulty_level: "Intermediate",
    description: "",
    relevant_roles: "",
    tools_related: "",
  });

  useEffect(() => {
    if (!admin) {
      navigate("/admin-login");
      return;
    }
    fetchData();
  }, [admin]);

  const getHeaders = () => ({});

  const fetchData = async () => {
    try {
      const [statsRes, collegesRes, skillsRes, jobsRes, coursesRes, syncRes, auditRes, cieRes] =
        await Promise.all([
          axios.get(`${API}/admin/statistics`, { withCredentials: true }),
          axios.get(`${API}/admin/colleges`, { withCredentials: true }),
          axios.get(`${API}/admin/skills`, { withCredentials: true }),
          axios.get(`${API}/admin/jobs`, { withCredentials: true }),
          axios.get(`${API}/admin/courses`, { withCredentials: true }),
          axios.get(`${API}/admin/sync/history`, { withCredentials: true }),
          axios.get(`${API}/admin/audit-logs`, { withCredentials: true }),
          axios.get(`${API}/admin/intelligence/status`, { withCredentials: true }).catch(() => ({ data: null })),
        ]);

      setStatistics(statsRes.data);
      setColleges(collegesRes.data?.colleges || []);
      setSkills(skillsRes.data?.skills || []);
      setJobs(jobsRes.data?.jobs || []);
      setCourses(coursesRes.data?.courses || []);
      setSyncHistory(syncRes.data?.history || []);
      setAuditLogs(auditRes.data?.logs || []);
      setCieStatus(cieRes?.data || null);
    } catch (error) {
      if (error.response?.status === 401 || error.response?.status === 403) {
        toast.error("Administrator session expired or unauthorized.");
        await adminLogout();
        navigate("/admin-login");
        return;
      }
      console.error("Error fetching admin data:", error);
      toast.error(formatApiError(error, "Failed to load admin data"));
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await adminLogout();
    navigate("/");
  };

  const handleTriggerSync = async () => {
    setSyncing(true);
    try {
      const res = await axios.post(
        `${API}/admin/sync/run`,
        { source_id: "curated_public_feed" },
        { withCredentials: true, headers: getHeaders() }
      );
      toast.success(res.data.message || "Data refresh triggered successfully!");
      await fetchData();
    } catch (error) {
      toast.error(formatApiError(error, "Sync failed"));
    } finally {
      setSyncing(false);
    }
  };

  const handleRefreshCie = async () => {
    setRefreshingCie(true);
    try {
      const res = await axios.post(
        `${API}/admin/intelligence/refresh`,
        {},
        { withCredentials: true, headers: getHeaders() }
      );
      toast.success(res.data.message || "Career Intelligence refresh complete!");
      await fetchData();
    } catch (error) {
      toast.error(formatApiError(error, "Career Intelligence refresh failed"));
    } finally {
      setRefreshingCie(false);
    }
  };

  const handleToggleCieSource = async (sourceId, nextEnabled) => {
    try {
      await axios.patch(
        `${API}/admin/intelligence/sources/${encodeURIComponent(sourceId)}`,
        { enabled: nextEnabled },
        { withCredentials: true, headers: getHeaders() }
      );
      toast.success(`Source ${sourceId} ${nextEnabled ? "enabled" : "disabled"}`);
      await fetchData();
    } catch (error) {
      toast.error(formatApiError(error, "Failed to update source status"));
    }
  };

  const handleRunMigration = async () => {
    if (
      !window.confirm(
        "Run initial database migration to seed/refresh collections from curated catalog?"
      )
    )
      return;
    setMigrating(true);
    try {
      await axios.post(
        `${API}/admin/migration/run`,
        {},
        { withCredentials: true, headers: getHeaders() }
      );
      toast.success("Database migration completed successfully!");
      await fetchData();
    } catch (error) {
      toast.error(formatApiError(error, "Migration failed"));
    } finally {
      setMigrating(false);
    }
  };

  const handleDelete = async (type, id) => {
    if (!window.confirm(`Are you sure you want to delete this ${type.slice(0, -1)}?`))
      return;
    try {
      await axios.delete(`${API}/admin/${type}/${id}`, {
        withCredentials: true,
        headers: getHeaders(),
      });
      toast.success(`${type.slice(0, -1)} deleted successfully`);
      fetchData();
    } catch (error) {
      toast.error(formatApiError(error, "Failed to delete item"));
    }
  };

  const handleStatusChange = async (type, id, newStatus) => {
    try {
      await axios.patch(
        `${API}/admin/${type}/${id}/status`,
        { status: newStatus },
        { withCredentials: true, headers: getHeaders() }
      );
      toast.success(`Status updated to ${newStatus}`);
      fetchData();
    } catch (error) {
      toast.error(formatApiError(error, "Failed to update status"));
    }
  };

  const handleSaveJob = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        job_title: jobForm.job_title,
        category: jobForm.category,
        avg_salary: Number(jobForm.avg_salary),
        demand_level: jobForm.demand_level,
        skills_required: jobForm.skills_required
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        city: jobForm.city
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        entry_requirements: jobForm.entry_requirements,
        career_path_summary: jobForm.career_path_summary,
        duration_to_employable: jobForm.duration_to_employable,
        status: "published",
      };

      if (editingItem) {
        await axios.put(`${API}/admin/jobs/${editingItem.job_id}`, payload, {
          withCredentials: true,
          headers: getHeaders(),
        });
        toast.success("Job updated successfully");
      } else {
        await axios.post(`${API}/admin/jobs`, payload, {
          withCredentials: true,
          headers: getHeaders(),
        });
        toast.success("Job added successfully");
      }
      setJobModalOpen(false);
      setEditingItem(null);
      fetchData();
    } catch (err) {
      toast.error(formatApiError(err, "Failed to save job"));
    }
  };

  const handleSaveSkill = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        skill_name: skillForm.skill_name,
        category: skillForm.category,
        difficulty_level: skillForm.difficulty_level,
        description: skillForm.description,
        relevant_roles: skillForm.relevant_roles
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        tools_related: skillForm.tools_related
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        status: "published",
      };

      if (editingItem) {
        await axios.put(`${API}/admin/skills/${editingItem.skill_id}`, payload, {
          withCredentials: true,
          headers: getHeaders(),
        });
        toast.success("Skill updated successfully");
      } else {
        await axios.post(`${API}/admin/skills`, payload, {
          withCredentials: true,
          headers: getHeaders(),
        });
        toast.success("Skill added successfully");
      }
      setSkillModalOpen(false);
      setEditingItem(null);
      fetchData();
    } catch (err) {
      toast.error(formatApiError(err, "Failed to save skill"));
    }
  };

  if (loading) {
    return (
      <div className="container-shell py-10 space-y-6">
        <LoadingState cards={4} columns={2} label="Loading Sankalp Data Control Center" />
      </div>
    );
  }

  const filteredJobs = jobs.filter((j) => {
    const matchesSearch =
      !searchTerm ||
      j.job_title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      j.category?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus =
      statusFilter === "all" || (j.status || "published") === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredSkills = skills.filter(
    (s) =>
      !searchTerm ||
      s.skill_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.category?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredCourses = courses.filter(
    (c) =>
      !searchTerm ||
      c.course_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.institution?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-[100dvh] bg-[#F5F2EA]" data-testid="admin-dashboard">
      {/* Admin Top Header */}
      <header className="border-b border-[#E1E5E2] bg-white text-[#021227]">
        <div className="container-shell flex flex-col justify-between gap-4 py-5 md:flex-row md:items-center">
          <div className="flex flex-wrap items-center gap-5">
            <BrandMark size="md" />
            <div className="border-l border-[#E1E5E2] pl-5">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#0D7377]" aria-hidden="true" />
                <span className="text-xs font-semibold uppercase tracking-wider text-[#0D7377]">
                  Data Control Center
                </span>
              </div>
              <h1 className="font-display text-xl font-bold text-[#021227] sm:text-2xl">
                Catalog &amp; Pipeline Control
              </h1>
              <p className="text-xs text-[#667477]">
                MongoDB Atlas • Live Ingestion Pipeline • {admin?.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              onClick={handleRefreshCie}
              disabled={refreshingCie}
              className="bg-[#0D7377] text-white hover:bg-[#0A5C60]"
              data-testid="btn-admin-refresh-cie"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshingCie ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>{refreshingCie ? "Refreshing CIE..." : "Refresh Career Intelligence"}</span>
            </Button>
            <Button
              onClick={handleTriggerSync}
              variant="outline"
              disabled={syncing}
              className="border-[#021227] bg-white text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
            >
              <RefreshCw
                className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>{syncing ? "Syncing..." : "Sync Feed"}</span>
            </Button>
            <Button
              onClick={handleRunMigration}
              variant="outline"
              disabled={migrating}
              className="border-[#021227] bg-white text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
            >
              <Database
                className={`h-4 w-4 ${migrating ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>{migrating ? "Migrating..." : "Seed DB"}</span>
            </Button>
            <Button
              onClick={handleLogout}
              variant="destructive"
              data-testid="btn-admin-logout"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Logout</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="container-shell py-8">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="flex h-auto flex-wrap justify-start gap-1.5 rounded-xl border border-[#E1E5E2] bg-white p-1.5">
            {[
              { value: "statistics", label: "Overview" },
              { value: "intelligence", label: "Career Intelligence" },
              { value: "jobs", label: `Jobs (${jobs.length})` },
              { value: "skills", label: `Skills (${skills.length})` },
              {
                value: "courses",
                label: `Courses (${courses.length || statistics?.total_courses || 0})`,
              },
              { value: "colleges", label: `Colleges (${colleges.length})` },
              { value: "sync_history", label: `Sync History (${syncHistory.length})` },
              { value: "audit_logs", label: `Audit Trail (${auditLogs.length})` },
            ].map((t) => (
              <TabsTrigger
                key={t.value}
                value={t.value}
                className="rounded-lg px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
              >
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* OVERVIEW */}
          <TabsContent value="statistics" className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Registered Users"
                value={statistics?.total_users || 0}
                icon={Users}
                tone="navy"
              />
              <StatCard
                label="Catalog Jobs"
                value={statistics?.total_jobs || jobs.length || 0}
                icon={Briefcase}
                tone="teal"
              />
              <StatCard
                label="Mapped Skills"
                value={statistics?.total_skills || skills.length || 0}
                icon={Award}
                tone="teal"
              />
              <StatCard
                label="Courses & Certs"
                value={statistics?.total_courses || courses.length || 40}
                icon={BookOpen}
                tone="neutral"
              />
            </div>

            <div className="surface-card flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
              <div>
                <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#021227]">
                  <Activity className="h-5 w-5 text-[#0D7377]" aria-hidden="true" />
                  <span>Career Intelligence Engine Status</span>
                </h2>
                <p className="mt-1 text-sm text-[#667477]">
                  Live market intelligence ({cieStatus?.counts?.active_opportunities ?? 0} active opportunities,{" "}
                  {cieStatus?.counts?.skill_trends ?? 0} scored skill trends,{" "}
                  {cieStatus?.counts?.learning_resources ?? 0} resources).
                  {cieStatus?.freshness?.last_successful_update
                    ? ` Last refreshed: ${formatIntelligenceTimestamp(cieStatus.freshness.last_successful_update)}.`
                    : " Not yet refreshed."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() => setActiveTab("intelligence")}
                  variant="outline"
                  className="border-[#021227] text-[#021227]"
                >
                  Inspect Sources
                </Button>
                <Button
                  size="sm"
                  onClick={handleRefreshCie}
                  disabled={refreshingCie}
                  className="bg-[#0D7377] text-white hover:bg-[#0A5C60]"
                >
                  {refreshingCie ? "Refreshing..." : "Refresh CIE Now"}
                </Button>
              </div>
            </div>

            {statistics?.recent_users && statistics.recent_users.length > 0 && (
              <div className="surface-card overflow-hidden p-6">
                <h2 className="mb-4 font-display text-xl font-bold text-[#021227]">
                  Recent Users
                </h2>
                <div className="overflow-x-auto rounded-xl border border-[#E1E5E2]">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#FAF8F3] text-xs font-semibold uppercase text-[#667477]">
                      <tr>
                        <th scope="col" className="px-4 py-3">Name</th>
                        <th scope="col" className="px-4 py-3">Email</th>
                        <th scope="col" className="px-4 py-3">Phone</th>
                        <th scope="col" className="px-4 py-3">Joined</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E1E5E2]">
                      {statistics.recent_users.map((u, idx) => (
                        <tr key={idx}>
                          <td className="px-4 py-3 font-medium text-[#021227]">{u.name}</td>
                          <td className="px-4 py-3 text-[#667477]">{u.email}</td>
                          <td className="px-4 py-3 text-[#667477]">{u.phone_no}</td>
                          <td className="px-4 py-3 text-[#667477] tabular-nums">
                            {new Date(u.created_at).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </TabsContent>

          {/* CAREER INTELLIGENCE ENGINE MONITORING */}
          <TabsContent value="intelligence" className="space-y-6" data-testid="admin-cie-tab">
            <FreshnessBanner freshness={cieStatus?.freshness} />

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Active Opportunities"
                value={cieStatus?.counts?.active_opportunities ?? 0}
                icon={Briefcase}
                tone="teal"
              />
              <StatCard
                label="Scored Skill Trends"
                value={cieStatus?.counts?.skill_trends ?? 0}
                icon={Award}
                tone="navy"
              />
              <StatCard
                label="Learning Resources"
                value={cieStatus?.counts?.learning_resources ?? 0}
                icon={BookOpen}
                tone="teal"
              />
              <StatCard
                label="History Snapshots"
                value={cieStatus?.counts?.trend_history_snapshots ?? 0}
                icon={Activity}
                tone="neutral"
              />
            </div>

            {cieStatus?.failed_sources?.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-[#F0C1BF] bg-[#FCECEB] p-4 text-sm text-[#A22C28]"
              >
                <p className="font-semibold">
                  {cieStatus.failed_sources.length} source(s) experiencing failures:
                </p>
                <ul className="mt-1 list-disc pl-5 text-xs">
                  {cieStatus.failed_sources.map((fs) => (
                    <li key={fs.source_id}>
                      <strong>{fs.source_name}</strong> ({fs.source_status}): {fs.error_message || "Fetch error"}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="surface-card overflow-hidden p-6 space-y-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#021227]">
                    External Intelligence Sources Health
                  </h2>
                  <p className="text-xs text-[#667477]">
                    Source reliability, update frequency, and operational status (credentials never exposed)
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={handleRefreshCie}
                  disabled={refreshingCie}
                  className="bg-[#0D7377] text-white hover:bg-[#0A5C60]"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${refreshingCie ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>{refreshingCie ? "Running Ingestion..." : "Trigger CIE Refresh"}</span>
                </Button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#E1E5E2]">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAF8F3] text-xs font-semibold uppercase text-[#667477]">
                    <tr>
                      <th scope="col" className="px-4 py-3">Source</th>
                      <th scope="col" className="px-4 py-3">Type</th>
                      <th scope="col" className="px-4 py-3">Status</th>
                      <th scope="col" className="px-4 py-3">Reliability</th>
                      <th scope="col" className="px-4 py-3">Last Success</th>
                      <th scope="col" className="px-4 py-3">Records</th>
                      <th scope="col" className="px-4 py-3">Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E5E2]">
                    {(cieStatus?.sources || []).map((src) => (
                      <tr key={src.source_id}>
                        <td className="px-4 py-3 font-medium text-[#021227]">
                          <div>{src.source_name}</div>
                          {src.error_message && (
                            <div className="text-[11px] text-[#667477]">{src.error_message}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#667477]">{src.source_type}</td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            variant={
                              src.source_status === "healthy"
                                ? "teal"
                                : src.source_status === "failing"
                                ? "danger"
                                : src.source_status === "degraded"
                                ? "warning"
                                : "neutral"
                            }
                          >
                            {src.source_status}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          {Math.round((src.reliability_score || 0) * 100)}%
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums">
                          {formatIntelligenceTimestamp(src.last_successful_fetch)}
                        </td>
                        <td className="px-4 py-3 tabular-nums">{src.records_last_run ?? 0}</td>
                        <td className="px-4 py-3">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleToggleCieSource(src.source_id, !src.enabled)}
                            className="text-xs"
                          >
                            {src.enabled ? "Disable" : "Enable"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="surface-card overflow-hidden p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-[#021227]">
                CIE Ingestion Run History
              </h2>
              <div className="overflow-x-auto rounded-xl border border-[#E1E5E2]">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAF8F3] text-xs font-semibold uppercase text-[#667477]">
                    <tr>
                      <th scope="col" className="px-4 py-3">Started</th>
                      <th scope="col" className="px-4 py-3">Trigger</th>
                      <th scope="col" className="px-4 py-3">Status</th>
                      <th scope="col" className="px-4 py-3">Collected</th>
                      <th scope="col" className="px-4 py-3">Added</th>
                      <th scope="col" className="px-4 py-3">Updated</th>
                      <th scope="col" className="px-4 py-3">Rejected</th>
                      <th scope="col" className="px-4 py-3">Trend Calc</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E5E2]">
                    {(cieStatus?.recent_runs || []).length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-6 text-center text-[#667477]">
                          No CIE ingestion runs recorded yet.
                        </td>
                      </tr>
                    ) : (
                      (cieStatus?.recent_runs || []).map((run) => (
                        <tr key={run.run_id}>
                          <td className="px-4 py-3 text-xs tabular-nums">
                            {formatIntelligenceTimestamp(run.started_at)}
                          </td>
                          <td className="px-4 py-3 text-xs">{run.trigger}</td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              variant={
                                run.status === "completed"
                                  ? "teal"
                                  : run.status === "partial_success"
                                  ? "warning"
                                  : "danger"
                              }
                            >
                              {run.status}
                            </StatusBadge>
                          </td>
                          <td className="px-4 py-3 tabular-nums">{run.records_collected}</td>
                          <td className="px-4 py-3 tabular-nums">{run.records_added}</td>
                          <td className="px-4 py-3 tabular-nums">{run.records_updated}</td>
                          <td className="px-4 py-3 tabular-nums">{run.records_rejected}</td>
                          <td className="px-4 py-3 text-xs">{run.trend_calculation_status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </TabsContent>

          {/* JOBS MANAGEMENT */}
          <TabsContent value="jobs" className="space-y-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-xl font-bold text-[#021227]">
                  Manage Career Roles ({filteredJobs.length})
                </h2>
                <p className="text-xs text-[#667477]">
                  Live roles feeding Margadarshak scoring, Samarthya matching, and Drishtikon trends
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Input
                  placeholder="Search jobs..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-60 bg-white"
                />
                <Button
                  onClick={() => {
                    setEditingItem(null);
                    setJobModalOpen(true);
                  }}
                  className="bg-[#0D7377] text-white hover:bg-[#0A5C60]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Job</span>
                </Button>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredJobs.map((job) => (
                <div key={job.job_id} className="surface-card flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-[#021227]">
                        {job.job_title}
                      </h3>
                      <StatusBadge variant={job.status === "archived" ? "neutral" : "teal"}>
                        {job.status || "published"}
                      </StatusBadge>
                    </div>
                    <p className="mt-1 text-xs text-[#667477]">{job.category}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <StatusBadge variant="navy">
                        ₹{(job.avg_salary / 100000).toFixed(1)}L/yr
                      </StatusBadge>
                      <StatusBadge variant="teal">{job.demand_level} Demand</StatusBadge>
                    </div>
                    <p className="mt-3 text-xs text-[#667477]">
                      Skills: {job.skills_required?.slice(0, 4).join(", ")}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#E1E5E2] pt-3">
                    <select
                      aria-label={`Status for ${job.job_title}`}
                      className="rounded-md border border-[#E1E5E2] bg-[#FAF8F3] px-2 py-1 text-xs text-[#021227]"
                      value={job.status || "published"}
                      onChange={(e) => handleStatusChange("jobs", job.job_id, e.target.value)}
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                      <option value="archived">Archived</option>
                    </select>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingItem(job);
                          setJobForm({
                            job_title: job.job_title,
                            category: job.category,
                            avg_salary: job.avg_salary,
                            demand_level: job.demand_level || "High",
                            skills_required: (job.skills_required || []).join(", "),
                            city: (job.city || []).join(", "),
                            entry_requirements: job.entry_requirements || "",
                            career_path_summary: job.career_path_summary || "",
                            duration_to_employable: job.duration_to_employable || "",
                          });
                          setJobModalOpen(true);
                        }}
                      >
                        <Edit className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDelete("jobs", job.job_id)}
                        className="text-[#A22C28] hover:bg-[#FCECEB]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          {/* SKILLS MANAGEMENT */}
          <TabsContent value="skills" className="space-y-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-xl font-bold text-[#021227]">
                  Manage Skills ({filteredSkills.length})
                </h2>
                <p className="text-xs text-[#667477]">
                  Skills repository powering the gap analyzer and learning roadmaps
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Input
                  placeholder="Search skills..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-60 bg-white"
                />
                <Button
                  onClick={() => {
                    setEditingItem(null);
                    setSkillModalOpen(true);
                  }}
                  className="bg-[#0D7377] text-white hover:bg-[#0A5C60]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Skill</span>
                </Button>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredSkills.map((skill) => (
                <div key={skill.skill_id} className="surface-card flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-[#021227]">
                        {skill.skill_name}
                      </h3>
                      <StatusBadge variant="neutral">{skill.difficulty_level}</StatusBadge>
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs text-[#667477]">
                      {skill.description}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <StatusBadge variant="teal">{skill.category}</StatusBadge>
                      {skill.avg_learning_duration && (
                        <StatusBadge variant="neutral">{skill.avg_learning_duration}</StatusBadge>
                      )}
                    </div>
                  </div>
                  <div className="mt-4 flex justify-end gap-1 border-t border-[#E1E5E2] pt-3">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingItem(skill);
                        setSkillForm({
                          skill_name: skill.skill_name,
                          category: skill.category,
                          difficulty_level: skill.difficulty_level,
                          description: skill.description || "",
                          relevant_roles: (skill.relevant_roles || []).join(", "),
                          tools_related: (skill.tools_related || []).join(", "),
                        });
                        setSkillModalOpen(true);
                      }}
                    >
                      <Edit className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete("skills", skill.skill_id)}
                      className="text-[#A22C28] hover:bg-[#FCECEB]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          {/* COURSES MANAGEMENT */}
          <TabsContent value="courses" className="space-y-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-xl font-bold text-[#021227]">
                  Manage Courses &amp; Bootcamps ({filteredCourses.length})
                </h2>
                <p className="text-xs text-[#667477]">
                  Learning opportunities mapped to skills in the Margadarshak scoring engine
                </p>
              </div>
              <Input
                placeholder="Search courses..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-60 bg-white"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredCourses.map((c) => (
                <div key={c.course_id} className="surface-card flex flex-col justify-between p-5">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#021227]">
                      {c.course_name}
                    </h3>
                    <p className="mt-1 text-xs text-[#667477]">{c.institution}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <StatusBadge variant="navy">{c.type}</StatusBadge>
                      <StatusBadge variant="teal">{c.mode}</StatusBadge>
                      <StatusBadge variant="neutral">
                        ₹{c.fees?.toLocaleString() || 0}
                      </StatusBadge>
                    </div>
                    <p className="mt-3 text-xs text-[#667477]">
                      Covers: {c.skills_covered?.slice(0, 3).join(", ")}
                    </p>
                  </div>
                  <div className="mt-4 flex justify-end border-t border-[#E1E5E2] pt-3">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete("courses", c.course_id)}
                      className="text-[#A22C28] hover:bg-[#FCECEB]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          {/* COLLEGES MANAGEMENT */}
          <TabsContent value="colleges" className="space-y-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <h2 className="font-display text-xl font-bold text-[#021227]">
                Manage Colleges &amp; Higher Degrees ({colleges.length})
              </h2>
              <Input
                placeholder="Search colleges..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-60 bg-white"
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {colleges.map((college) => (
                <div
                  key={college.college_id || college.course_id}
                  className="surface-card flex flex-col justify-between p-5"
                >
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#021227]">
                      {college.program_name || college.course_name}
                    </h3>
                    <p className="mt-1 text-xs text-[#667477]">
                      {college.college_name || college.institution}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <StatusBadge variant="navy">
                        {college.degree_type || college.type}
                      </StatusBadge>
                      <StatusBadge variant="teal">{college.mode}</StatusBadge>
                      <StatusBadge variant="neutral">{college.city || "All"}</StatusBadge>
                    </div>
                  </div>
                  <div className="mt-4 flex justify-end border-t border-[#E1E5E2] pt-3">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        handleDelete("colleges", college.college_id || college.course_id)
                      }
                      className="text-[#A22C28] hover:bg-[#FCECEB]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          {/* SYNC HISTORY */}
          <TabsContent value="sync_history" className="space-y-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-xl font-bold text-[#021227]">
                  Ingestion &amp; Refresh Sync Runs
                </h2>
                <p className="text-xs text-[#667477]">
                  Automated and manual sync executions recorded for pipeline traceability
                </p>
              </div>
              <Button
                onClick={handleTriggerSync}
                disabled={syncing}
                className="bg-[#0D7377] text-white hover:bg-[#0A5C60]"
              >
                <RefreshCw
                  className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>Trigger Sync Now</span>
              </Button>
            </div>

            <div className="surface-card overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FAF8F3] text-xs font-semibold uppercase text-[#667477]">
                  <tr>
                    <th scope="col" className="px-4 py-3">Run ID</th>
                    <th scope="col" className="px-4 py-3">Source</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3">Fetched</th>
                    <th scope="col" className="px-4 py-3">Created</th>
                    <th scope="col" className="px-4 py-3">Updated</th>
                    <th scope="col" className="px-4 py-3">Started At</th>
                    <th scope="col" className="px-4 py-3">Completed At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E5E2]">
                  {syncHistory.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-center text-[#667477]">
                        No sync runs recorded yet. Click &quot;Trigger Sync Now&quot; to test.
                      </td>
                    </tr>
                  ) : (
                    syncHistory.map((run, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-3 font-mono text-xs">
                          {run.run_id?.substring(0, 8)}...
                        </td>
                        <td className="px-4 py-3">{run.source_name}</td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            variant={run.status === "completed" ? "teal" : "danger"}
                          >
                            {run.status}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3 tabular-nums">{run.fetched_count}</td>
                        <td className="px-4 py-3 tabular-nums">{run.created_count}</td>
                        <td className="px-4 py-3 tabular-nums">{run.updated_count}</td>
                        <td className="px-4 py-3 text-xs tabular-nums">
                          {new Date(run.started_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums">
                          {run.completed_at
                            ? new Date(run.completed_at).toLocaleString()
                            : "In Progress"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </TabsContent>

          {/* AUDIT LOGS */}
          <TabsContent value="audit_logs" className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-[#021227]">
                Administrative Audit Trail
              </h2>
              <p className="text-xs text-[#667477]">
                Immutable log of mutations, status changes, and ingestion records
              </p>
            </div>

            <div className="surface-card overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FAF8F3] text-xs font-semibold uppercase text-[#667477]">
                  <tr>
                    <th scope="col" className="px-4 py-3">Timestamp</th>
                    <th scope="col" className="px-4 py-3">Action</th>
                    <th scope="col" className="px-4 py-3">Collection</th>
                    <th scope="col" className="px-4 py-3">Entity ID</th>
                    <th scope="col" className="px-4 py-3">Actor</th>
                    <th scope="col" className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E5E2]">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-[#667477]">
                        No audit events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-3 text-xs tabular-nums">
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge variant="navy">
                            <span className="uppercase">{log.action}</span>
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3">{log.collection_name}</td>
                        <td className="px-4 py-3 tabular-nums">{log.entity_id}</td>
                        <td className="px-4 py-3 text-xs">{log.actor}</td>
                        <td className="max-w-xs truncate px-4 py-3 text-xs text-[#667477]">
                          {JSON.stringify(log.changes || {})}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </TabsContent>
        </Tabs>
      </main>

      {/* ADD / EDIT JOB DIALOG */}
      <Dialog open={jobModalOpen} onOpenChange={setJobModalOpen}>
        <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl text-[#021227]">
              {editingItem ? "Edit Career Role" : "Add New Career Role"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveJob} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="admin-job-title">Job Title</Label>
              <Input
                id="admin-job-title"
                value={jobForm.job_title}
                onChange={(e) => setJobForm({ ...jobForm, job_title: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-job-category">Category</Label>
              <Input
                id="admin-job-category"
                value={jobForm.category}
                onChange={(e) => setJobForm({ ...jobForm, category: e.target.value })}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-job-salary">Average Salary (₹/yr)</Label>
                <Input
                  id="admin-job-salary"
                  type="number"
                  value={jobForm.avg_salary}
                  onChange={(e) => setJobForm({ ...jobForm, avg_salary: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="admin-job-demand">Demand Level</Label>
                <select
                  id="admin-job-demand"
                  className="w-full rounded-md border border-[#E1E5E2] bg-white px-3 py-2 text-sm"
                  value={jobForm.demand_level}
                  onChange={(e) => setJobForm({ ...jobForm, demand_level: e.target.value })}
                >
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low-Medium">Low-Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-job-skills">Required Skills (comma separated)</Label>
              <Input
                id="admin-job-skills"
                value={jobForm.skills_required}
                onChange={(e) => setJobForm({ ...jobForm, skills_required: e.target.value })}
                placeholder="Python, SQL, Machine Learning"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-job-city">Target Cities (comma separated)</Label>
              <Input
                id="admin-job-city"
                value={jobForm.city}
                onChange={(e) => setJobForm({ ...jobForm, city: e.target.value })}
                placeholder="Mumbai, Pune, Nagpur"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-job-entry">Entry Requirements</Label>
              <Textarea
                id="admin-job-entry"
                value={jobForm.entry_requirements}
                onChange={(e) =>
                  setJobForm({ ...jobForm, entry_requirements: e.target.value })
                }
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setJobModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="bg-[#0D7377] text-white hover:bg-[#0A5C60]">
                Save Role
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ADD / EDIT SKILL DIALOG */}
      <Dialog open={skillModalOpen} onOpenChange={setSkillModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-xl text-[#021227]">
              {editingItem ? "Edit Skill" : "Add New Skill"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveSkill} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="admin-skill-name">Skill Name</Label>
              <Input
                id="admin-skill-name"
                value={skillForm.skill_name}
                onChange={(e) => setSkillForm({ ...skillForm, skill_name: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-skill-category">Category</Label>
              <Input
                id="admin-skill-category"
                value={skillForm.category}
                onChange={(e) => setSkillForm({ ...skillForm, category: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-skill-difficulty">Difficulty Level</Label>
              <select
                id="admin-skill-difficulty"
                className="w-full rounded-md border border-[#E1E5E2] bg-white px-3 py-2 text-sm"
                value={skillForm.difficulty_level}
                onChange={(e) =>
                  setSkillForm({ ...skillForm, difficulty_level: e.target.value })
                }
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-skill-desc">Description</Label>
              <Textarea
                id="admin-skill-desc"
                value={skillForm.description}
                onChange={(e) => setSkillForm({ ...skillForm, description: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setSkillModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="bg-[#0D7377] text-white hover:bg-[#0A5C60]">
                Save Skill
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminDashboard;
