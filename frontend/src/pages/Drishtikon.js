import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  BarChart3,
  TrendingUp,
  IndianRupee,
  Briefcase,
  Award,
  Layers,
  Database,
} from "lucide-react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { useAuth } from "../context/AuthContext";
import { API } from "../lib/api";
import { formatApiError } from "../lib/errors";
import {
  PageHeader,
  StatCard,
  StatusBadge,
  LoadingState,
  EmptyState,
  ErrorState,
  FreshnessBanner,
} from "@/components/ds";
import { cn } from "@/lib/utils";

const CHART_PALETTE = [
  "#0D7377",
  "#021227",
  "#149196",
  "#1C3A63",
  "#4AA3A6",
  "#3B587E",
  "#08494C",
  "#667477",
];

const Drishtikon = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [insights, setInsights] = useState(null);
  const [salaryTrends, setSalaryTrends] = useState([]);
  const [daysWindow, setDaysWindow] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchData(daysWindow);
  }, [daysWindow]);

  const fetchData = async (days = 30) => {
    setLoading(true);
    setError("");
    try {
      const [insightsRes, salaryRes] = await Promise.all([
        axios.get(`${API}/drishtikon/insights`, { params: { days } }),
        axios.get(`${API}/drishtikon/salary-trends`),
      ]);
      setInsights(insightsRes.data);
      setSalaryTrends(salaryRes.data.salary_trends || []);
    } catch (err) {
      setError(formatApiError(err, "Failed to load market insights."));
    } finally {
      setLoading(false);
    }
  };

  const wrapperClass = user ? "space-y-6" : "container-shell py-8 space-y-6";

  if (loading) {
    return (
      <div className={wrapperClass}>
        <PageHeader
          eyebrow="Drishtikon • Historical Market Intelligence"
          title="DRISHTIKON"
          subtitle="Industry compensation benchmarks, demand signals, and historical skill trends."
          icon={BarChart3}
        />
        <LoadingState cards={4} columns={2} label="Loading market insights" />
      </div>
    );
  }

  if (error || !insights) {
    return (
      <div className={wrapperClass}>
        <ErrorState
          title="Market insights unavailable"
          message={error || "Could not retrieve analytics from the catalog."}
          onRetry={() => fetchData(daysWindow)}
        />
      </div>
    );
  }

  const maxSkillDemand = insights.top_emerging_skills?.[0]?.demand || 1;
  const topSalaryData = salaryTrends.slice(0, 8).map((item) => ({
    ...item,
    shortCategory:
      item.category.length > 22 ? `${item.category.slice(0, 20)}…` : item.category,
  }));

  const cie = insights.cie_analytics || {};
  const history = cie.history || {};
  const topScoredSkills = cie.top_scored_skills || [];
  const industryDist = cie.industry_distribution || [];
  const statusBreakdown = cie.status_breakdown || {};
  const confidenceBreakdown = cie.confidence_breakdown || {};
  const sourceCoverage = cie.source_coverage || {};
  const geoDist = cie.geographic_distribution || {};

  return (
    <div className={wrapperClass} data-testid="drishtikon-page">
      <PageHeader
        eyebrow="Drishtikon • Historical Market Intelligence"
        title="DRISHTIKON"
        subtitle="Track skill demand over time, role and industry distributions, confidence coverage, and compensation benchmarks."
        icon={BarChart3}
        actions={
          <div className="flex items-center gap-1.5" role="group" aria-label="Historical date range">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDaysWindow(d)}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                  daysWindow === d
                    ? "border-[#0D7377] bg-[#0D7377] text-white"
                    : "border-[#E1E5E2] bg-white text-[#021227] hover:bg-[#DCE9E6]/50"
                )}
              >
                {d}d
              </button>
            ))}
          </div>
        }
      />

      <FreshnessBanner freshness={cie.freshness} />

      {/* KPI Metrics Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="High Demand Jobs"
          value={insights.high_demand_count}
          hint="Catalog roles flagged High demand"
          icon={TrendingUp}
          tone="teal"
          valueTestId="high-demand-count"
        />
        <StatCard
          label="Average Salary"
          value={`₹${(insights.salary_insights.average / 100000).toFixed(1)}L`}
          hint="Annual benchmark across catalog"
          icon={IndianRupee}
          tone="navy"
          valueTestId="avg-salary"
        />
        <StatCard
          label="Jobs Analyzed"
          value={insights.total_jobs_analyzed}
          hint={
            cie.active_opportunities_count
              ? `+ ${cie.active_opportunities_count} live CIE opportunities`
              : "Published roles evaluated"
          }
          icon={Briefcase}
          tone="teal"
          valueTestId="jobs-analyzed"
        />
        <StatCard
          label="Scored CIE Skills"
          value={cie.scored_skills_count || insights.top_emerging_skills.length}
          hint={`${sourceCoverage.healthy_sources ?? 0}/${sourceCoverage.total_sources ?? 0} active intelligence sources`}
          icon={Award}
          tone="neutral"
          valueTestId="top-skills-count"
        />
      </div>

      {/* Historical Skill Demand Trends Over Time (Genuine Stored Records Only) */}
      <section className="surface-card p-6 space-y-4" data-testid="drishtikon-history-section">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-xl font-bold text-[#021227]">
              Skill Demand Trends Over Time ({daysWindow}-Day Window)
            </h2>
            <p className="text-xs text-[#667477]">
              Computed strictly from stored daily historical snapshots in trend_history
            </p>
          </div>
          <StatusBadge variant={history.has_sufficient_history ? "teal" : "neutral"}>
            {history.measurement_dates_count || 0} measurement{" "}
            {history.measurement_dates_count === 1 ? "day" : "days"} recorded
          </StatusBadge>
        </div>

        {history.has_sufficient_history && history.series?.length >= 2 ? (
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history.series} margin={{ top: 10, right: 20, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E1E5E2" />
                <XAxis dataKey="date" tick={{ fill: "#667477", fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fill: "#667477", fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    border: "1px solid #E1E5E2",
                    borderRadius: "0.75rem",
                    fontSize: "0.8125rem",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                {(history.tracked_skills || []).map((skName, idx) => (
                  <Line
                    key={skName}
                    type="monotone"
                    dataKey={skName}
                    stroke={CHART_PALETTE[idx % CHART_PALETTE.length]}
                    strokeWidth={2.2}
                    dot={{ r: 3.5 }}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState
            icon={Layers}
            title="Historical trend series is still collecting"
            description={
              history.measurement_dates_count === 1
                ? `Baseline snapshot recorded for ${history.measurement_dates?.[0]}. At least 2 distinct measurement days are required to plot genuine historical movement without fabricating data.`
                : "No historical trend snapshots have been recorded yet. Scheduled Career Intelligence Engine runs populate daily measurements automatically."
            }
          />
        )}
      </section>

      {/* Live CIE Industry Distribution & Confidence Coverage */}
      {cie.available && (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="surface-card p-6 lg:col-span-7">
            <div className="mb-4">
              <h2 className="font-display text-xl font-bold text-[#021227]">
                Live Opportunity Distribution by Industry
              </h2>
              <p className="text-xs text-[#667477]">
                Active validated job listings grouped by industry category
              </p>
            </div>
            {industryDist.length === 0 ? (
              <p className="text-sm text-[#667477]">No live opportunity records yet.</p>
            ) : (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={industryDist.slice(0, 8)}
                    layout="vertical"
                    margin={{ top: 6, right: 24, left: 8, bottom: 6 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E1E5E2" horizontal={false} />
                    <XAxis type="number" tick={{ fill: "#667477", fontSize: 12 }} />
                    <YAxis
                      type="category"
                      dataKey="industry"
                      width={150}
                      tick={{ fill: "#021227", fontSize: 12, fontWeight: 500 }}
                    />
                    <Tooltip />
                    <Bar dataKey="opportunity_count" fill="#021227" radius={[0, 6, 6, 0]} barSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="surface-card p-6 space-y-5 lg:col-span-5">
            <div>
              <h2 className="font-display text-xl font-bold text-[#021227]">
                Signal Status &amp; Source Coverage
              </h2>
              <p className="text-xs text-[#667477]">
                Breakdown of tracked skills by evidence confidence and trend state
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#667477]">
                New vs. Established Signals
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {Object.entries(statusBreakdown).map(([k, count]) => (
                  <div key={k} className="flex items-center justify-between rounded-lg bg-[#FAF8F3] px-3 py-2">
                    <span className="font-medium text-[#021227]">{k}</span>
                    <span className="font-bold text-[#0D7377] tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-[#E1E5E2] pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#667477]">
                Indian Market Coverage
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs" data-testid="drishtikon-geo-section">
                <div className="flex items-center justify-between rounded-lg bg-[#FAF8F3] px-3 py-2">
                  <span className="font-medium text-[#021227]">Pune</span>
                  <span className="font-bold text-[#0D7377] tabular-nums">{geoDist.pune ?? 0}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[#FAF8F3] px-3 py-2">
                  <span className="font-medium text-[#021227]">Bengaluru</span>
                  <span className="font-bold text-[#0D7377] tabular-nums">{geoDist.bengaluru ?? 0}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[#FAF8F3] px-3 py-2">
                  <span className="font-medium text-[#021227]">Mumbai</span>
                  <span className="font-bold text-[#0D7377] tabular-nums">{geoDist.mumbai ?? 0}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[#FAF8F3] px-3 py-2">
                  <span className="font-medium text-[#021227]">Remote (India)</span>
                  <span className="font-bold text-[#021227] tabular-nums">{geoDist.remote_india ?? 0}</span>
                </div>
              </div>
              {geoDist.excluded_international > 0 && (
                <p className="text-[11px] text-[#667477]">
                  {geoDist.excluded_international} non-India listings excluded from the primary career feed.
                </p>
              )}
            </div>

            <div className="space-y-2.5 border-t border-[#E1E5E2] pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#667477]">
                Evidence Confidence
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {Object.entries(confidenceBreakdown).map(([k, count]) => (
                  <div key={k} className="flex items-center justify-between rounded-lg bg-[#FAF8F3] px-3 py-2">
                    <span className="truncate font-medium text-[#021227]">{k}</span>
                    <span className="font-bold text-[#021227] tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#B7D3CE] bg-[#DCE9E6]/45 px-4 py-3 text-xs">
              <span className="inline-flex items-center gap-2 font-medium text-[#021227]">
                <Database className="h-4 w-4 text-[#0D7377]" aria-hidden="true" />
                Active External Sources
              </span>
              <span className="font-bold text-[#0D7377] tabular-nums">
                {sourceCoverage.healthy_sources ?? 0} / {sourceCoverage.total_sources ?? 0}
              </span>
            </div>
          </section>
        </div>
      )}

      {/* Existing Salary & Domain Charts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="surface-card p-6 lg:col-span-7">
          <div className="mb-4">
            <h2 className="font-display text-xl font-bold text-[#021227]">
              Salary Trends by Domain
            </h2>
            <p className="text-xs text-[#667477]">
              Average annual compensation (in ₹ Lakhs) across career categories
            </p>
          </div>
          <div className="h-[360px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topSalaryData}
                layout="vertical"
                margin={{ top: 8, right: 24, left: 8, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E1E5E2" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => `₹${(v / 100000).toFixed(0)}L`}
                  tick={{ fill: "#667477", fontSize: 12 }}
                  axisLine={{ stroke: "#CBD2CE" }}
                />
                <YAxis
                  type="category"
                  dataKey="shortCategory"
                  width={155}
                  tick={{ fill: "#021227", fontSize: 12, fontWeight: 500 }}
                  axisLine={{ stroke: "#CBD2CE" }}
                />
                <Tooltip
                  formatter={(value) => [`₹${(value / 100000).toFixed(1)}L / year`, "Avg Salary"]}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    border: "1px solid #E1E5E2",
                    borderRadius: "0.75rem",
                    fontSize: "0.8125rem",
                  }}
                />
                <Bar dataKey="average_salary" fill="#0D7377" radius={[0, 6, 6, 0]} barSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="surface-card p-6 lg:col-span-5">
          <div className="mb-4">
            <h2 className="font-display text-xl font-bold text-[#021227]">
              Trending Domains
            </h2>
            <p className="text-xs text-[#667477]">
              Distribution of analyzed job roles across domains
            </p>
          </div>
          <div className="h-[360px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={insights.trending_domains.slice(0, 7)}
                  dataKey="job_count"
                  nameKey="domain"
                  cx="50%"
                  cy="45%"
                  innerRadius={56}
                  outerRadius={98}
                  paddingAngle={2}
                >
                  {insights.trending_domains.slice(0, 7).map((entry, index) => (
                    <Cell
                      key={`cell-${entry.domain}-${index}`}
                      fill={CHART_PALETTE[index % CHART_PALETTE.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => [`${value} roles`, "Count"]}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    border: "1px solid #E1E5E2",
                    borderRadius: "0.75rem",
                    fontSize: "0.8125rem",
                  }}
                />
                <Legend
                  verticalAlign="bottom"
                  height={64}
                  wrapperStyle={{ fontSize: "12px", color: "#021227" }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Top Scored Skills (Live CIE when available, else Catalog Skills) */}
      <section className="surface-card p-6">
        <div className="mb-5">
          <h2 className="font-display text-xl font-bold text-[#021227]">
            {topScoredSkills.length > 0 ? "Top Market-Scored Skills (CIE)" : "Top Emerging Skills"}
          </h2>
          <p className="text-xs text-[#667477]">
            {topScoredSkills.length > 0
              ? "Ranked by explainable 0–100 Career Intelligence trend score across verified sources"
              : "Ranked by how often each skill appears in active role requirements"}
          </p>
        </div>

        {topScoredSkills.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {topScoredSkills.slice(0, 10).map((sk, idx) => (
              <button
                key={sk.skill_id}
                type="button"
                onClick={() => navigate(`/jigyasa/skill/${sk.skill_id}`)}
                data-testid={`skill-item-${idx}`}
                className="flex items-center gap-4 rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] p-4 text-left transition-colors hover:border-[#0D7377]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0D7377] font-mono text-xs font-bold text-white">
                  #{idx + 1}
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate font-sans text-sm font-semibold text-[#021227]">
                      {sk.skill_name}
                    </h3>
                    <span className="shrink-0 text-xs font-semibold text-[#0D7377] tabular-nums">
                      {sk.current_score}/100 • {sk.confidence_level}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCE9E6]">
                    <div
                      className="h-full rounded-full bg-[#0D7377] transition-[width] duration-500"
                      style={{ width: `${Math.min(100, sk.current_score || 0)}%` }}
                    />
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {insights.top_emerging_skills.map((skill, idx) => {
              const pct = Math.round((skill.demand / maxSkillDemand) * 100);
              return (
                <div
                  key={skill.skill}
                  data-testid={`skill-item-${idx}`}
                  className="flex items-center gap-4 rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] p-4"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0D7377] font-mono text-xs font-bold text-white">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate font-sans text-sm font-semibold text-[#021227]">
                        {skill.skill}
                      </h3>
                      <span className="shrink-0 text-xs font-medium text-[#667477] tabular-nums">
                        {skill.demand} mentions
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#DCE9E6]">
                      <div
                        className="h-full rounded-full bg-[#0D7377] transition-[width] duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Salary Range & Sector Summary */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="surface-card p-6">
          <h3 className="font-display text-lg font-bold text-[#021227]">
            Compensation Range
          </h3>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-[#FAF8F3] px-4 py-3">
              <dt className="text-[#667477]">Highest Average Role Salary</dt>
              <dd className="font-bold text-[#021227] tabular-nums">
                ₹{(insights.salary_insights.highest / 100000).toFixed(1)}L / yr
              </dd>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-[#DCE9E6]/50 px-4 py-3">
              <dt className="text-[#021227]">Catalog Mean Salary</dt>
              <dd className="font-bold text-[#0D7377] tabular-nums">
                ₹{(insights.salary_insights.average / 100000).toFixed(1)}L / yr
              </dd>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-[#FAF8F3] px-4 py-3">
              <dt className="text-[#667477]">Entry Baseline Salary</dt>
              <dd className="font-bold text-[#021227] tabular-nums">
                ₹{(insights.salary_insights.lowest / 100000).toFixed(1)}L / yr
              </dd>
            </div>
          </dl>
        </section>

        <section className="surface-card p-6">
          <h3 className="font-display text-lg font-bold text-[#021227]">
            Domain Takeaways
          </h3>
          <div className="mt-4 space-y-3">
            {insights.trending_domains.slice(0, 3).map((dom) => (
              <div
                key={dom.domain}
                className="flex items-center justify-between rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <TrendingUp className="h-4 w-4 text-[#0D7377]" aria-hidden="true" />
                  <span className="text-sm font-semibold text-[#021227]">{dom.domain}</span>
                </div>
                <span className="text-xs font-semibold text-[#667477] tabular-nums">
                  {dom.job_count} {dom.job_count === 1 ? "role" : "roles"}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

export default Drishtikon;
