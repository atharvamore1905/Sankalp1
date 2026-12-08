import { useState, useEffect } from "react";
import axios from "axios";
import { BarChart3, TrendingUp, IndianRupee, Briefcase, Award } from "lucide-react";
import {
  BarChart,
  Bar,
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
  LoadingState,
  ErrorState,
} from "@/components/ds";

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
  const [insights, setInsights] = useState(null);
  const [salaryTrends, setSalaryTrends] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    setError("");
    try {
      const [insightsRes, salaryRes] = await Promise.all([
        axios.get(`${API}/drishtikon/insights`),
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
          eyebrow="Drishtikon • Market Intelligence"
          title="DRISHTIKON"
          subtitle="Industry compensation benchmarks, demand signals, and emerging skill trends."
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
          onRetry={fetchData}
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

  return (
    <div className={wrapperClass} data-testid="drishtikon-page">
      <PageHeader
        eyebrow="Drishtikon • Market Intelligence"
        title="DRISHTIKON"
        subtitle="Understand market trends, salary benchmarks by domain, and the skills appearing most frequently across roles."
        icon={BarChart3}
      />

      {/* KPI Metrics Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="High Demand Jobs"
          value={insights.high_demand_count}
          hint="Roles flagged High demand"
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
          hint="Published roles evaluated"
          icon={Briefcase}
          tone="teal"
          valueTestId="jobs-analyzed"
        />
        <StatCard
          label="Top Skills Tracked"
          value={insights.top_emerging_skills.length}
          hint="Most requested competencies"
          icon={Award}
          tone="neutral"
          valueTestId="top-skills-count"
        />
      </div>

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Horizontal Bar Chart */}
        <section className="surface-card p-6 lg:col-span-7">
          <div className="mb-4">
            <h2 className="font-display text-xl font-bold text-[#021227]">
              Salary Trends by Domain
            </h2>
            <p className="text-xs text-[#667477]">
              Average annual compensation (in ₹ Lakhs) across top career categories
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

        {/* Donut Chart for Domain Distribution */}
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

      {/* Top Emerging Skills */}
      <section className="surface-card p-6">
        <div className="mb-5">
          <h2 className="font-display text-xl font-bold text-[#021227]">
            Top Emerging Skills
          </h2>
          <p className="text-xs text-[#667477]">
            Ranked by how often each skill appears in active role requirements
          </p>
        </div>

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
