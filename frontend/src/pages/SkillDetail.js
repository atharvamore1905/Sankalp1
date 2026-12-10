import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  ArrowLeft,
  ExternalLink,
  Clock,
  BookOpen,
  Award,
  TrendingUp,
  Briefcase,
  Database,
  Layers,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { useAuth } from "../context/AuthContext";
import { API, isSafeHttpUrl } from "../lib/api";
import { Button } from "@/components/ui/button";
import {
  PageHeader,
  StatusBadge,
  LoadingState,
  ErrorState,
  EmptyState,
  formatIntelligenceTimestamp,
} from "@/components/ds";

const SkillDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [skill, setSkill] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const fetchSkill = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await axios.get(`${API}/intelligence/skills/${encodeURIComponent(id)}`);
        if (active) setSkill(res.data);
      } catch (err) {
        if (active) setError("Skill entry could not be found.");
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchSkill();
    return () => {
      active = false;
    };
  }, [id]);

  const wrapperClass = user ? "space-y-6" : "container-shell py-8 space-y-6";

  if (loading) {
    return (
      <div className={wrapperClass}>
        <LoadingState cards={2} columns={2} label="Loading skill intelligence" />
      </div>
    );
  }

  if (error || !skill) {
    return (
      <div className={wrapperClass}>
        <ErrorState
          title="Skill not found"
          message={error || "The requested skill is unavailable."}
          onRetry={() => navigate("/jigyasa")}
        />
      </div>
    );
  }

  const trend = skill.trend || {};
  const signals = trend.demand_signals || {};
  const hasScore = trend.current_score !== null && trend.current_score !== undefined;
  const historyPoints = (skill.trend_history || []).filter(
    (h) => h.score !== null && h.score !== undefined
  );
  const complementary = skill.complementary_skills?.length
    ? skill.complementary_skills
    : skill.tools_related || [];

  return (
    <div className={wrapperClass} data-testid="skill-detail-page">
      <div>
        <Button
          onClick={() => navigate("/jigyasa")}
          variant="ghost"
          className="mb-3 -ml-2 text-[#021227] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
          data-testid="back-button"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Jigyasa</span>
        </Button>

        <PageHeader
          eyebrow={skill.category}
          title={skill.skill_name}
          subtitle={`Last updated: ${formatIntelligenceTimestamp(skill.last_updated)}${
            skill.avg_learning_duration ? ` • Estimated learning time: ${skill.avg_learning_duration}` : ""
          }`}
          icon={Award}
          titleTestId="skill-title"
          meta={
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge variant={hasScore ? "teal" : "neutral"} icon={TrendingUp}>
                {hasScore ? `Trend Score: ${trend.current_score}/100 (${trend.trend_status})` : trend.trend_status || "Insufficient data"}
              </StatusBadge>
              <StatusBadge variant="navy">{trend.confidence_level || "Insufficient evidence"}</StatusBadge>
              {skill.difficulty_level && (
                <StatusBadge variant="neutral">{skill.difficulty_level}</StatusBadge>
              )}
            </div>
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <section className="surface-card p-6">
            <h2 className="font-display text-xl font-bold text-[#021227]">Skill Overview</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#667477] sm:text-base">
              {skill.description}
            </p>
          </section>

          {/* Demand Signals */}
          <section className="surface-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#021227]">Market Demand Signals</h2>
              {trend.growth_rate !== null && trend.growth_rate !== undefined && (
                <StatusBadge variant={trend.growth_rate >= 0 ? "teal" : "danger"}>
                  {trend.growth_rate > 0 ? "+" : ""}
                  {trend.growth_rate}% vs prior window
                </StatusBadge>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-[#FAF8F3] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667477]">
                  Job Mentions
                </p>
                <p className="mt-1 font-display text-xl font-bold text-[#021227] tabular-nums">
                  {signals.job_mentions ?? 0}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF8F3] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667477]">
                  Ecosystem Signals
                </p>
                <p className="mt-1 font-display text-xl font-bold text-[#021227] tabular-nums">
                  {signals.ecosystem_mentions ?? 0}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF8F3] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667477]">
                  Independent Sources
                </p>
                <p className="mt-1 font-display text-xl font-bold text-[#021227] tabular-nums">
                  {signals.source_count ?? 0}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF8F3] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667477]">
                  Recent (14d)
                </p>
                <p className="mt-1 font-display text-xl font-bold text-[#021227] tabular-nums">
                  {signals.recent_job_mentions_14d ?? 0}
                </p>
              </div>
            </div>
          </section>

          {/* Historical Trend Chart (Genuine Records Only) */}
          <section className="surface-card p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#021227]">Historical Trend</h2>
            {historyPoints.length >= 2 ? (
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={historyPoints} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E1E5E2" />
                    <XAxis dataKey="measurement_date" tick={{ fill: "#667477", fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: "#667477", fontSize: 11 }} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="score"
                      stroke="#0D7377"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: "#0D7377" }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={Layers}
                title="Historical comparison is still accumulating"
                description={
                  historyPoints.length === 1
                    ? `1 measurement recorded (${historyPoints[0].measurement_date}: ${historyPoints[0].score}/100). Multi-day trend lines appear automatically as scheduled runs complete.`
                    : "No multi-day historical snapshots recorded yet for this skill."
                }
              />
            )}
          </section>

          {/* Related Job Roles */}
          <section className="surface-card p-6">
            <h2 className="font-display text-xl font-bold text-[#021227]">Related Job Roles</h2>
            <div className="mt-3 space-y-2.5">
              {(skill.relevant_roles || []).length === 0 ? (
                <p className="text-sm text-[#667477]">No linked job roles recorded yet.</p>
              ) : (
                skill.relevant_roles.map((role, idx) => (
                  <div
                    key={idx}
                    data-testid={`role-item-${idx}`}
                    className="flex items-center gap-3 rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] px-4 py-3 text-sm font-medium text-[#021227]"
                  >
                    <BookOpen className="h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                    <span>{role}</span>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Relevant Live Opportunities */}
          {skill.opportunities?.length > 0 && (
            <section className="surface-card p-6 space-y-3">
              <h2 className="font-display text-xl font-bold text-[#021227]">
                Active Opportunities Requiring {skill.skill_name}
              </h2>
              <div className="space-y-3">
                {skill.opportunities.slice(0, 6).map((opp) => (
                  <div
                    key={opp.opportunity_id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="font-semibold text-[#021227]">{opp.title}</p>
                      <p className="text-xs text-[#667477]">
                        {opp.organization} • {opp.location} • {opp.source_name}
                      </p>
                    </div>
                    {isSafeHttpUrl(opp.original_url) && (
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="shrink-0 border-[#0D7377] text-[#0D7377] hover:bg-[#0D7377] hover:text-white"
                      >
                        <a href={opp.original_url} target="_blank" rel="noopener noreferrer">
                          <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>View Listing</span>
                        </a>
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Complementary Skills */}
          <section className="surface-card p-6">
            <h2 className="font-display text-xl font-bold text-[#021227]">
              Complementary Skills &amp; Tools
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {complementary.map((tool, idx) => (
                <StatusBadge key={idx} variant="navy" data-testid={`tool-badge-${idx}`}>
                  {tool}
                </StatusBadge>
              ))}
            </div>
          </section>

          {/* Learning Resources */}
          {(skill.learning_resources?.length > 0 ||
            (skill.source_links && skill.source_links.some(isSafeHttpUrl))) && (
            <section className="surface-card p-6 space-y-3">
              <h2 className="font-display text-xl font-bold text-[#021227]">Learning Resources</h2>
              <div className="space-y-2.5">
                {(skill.learning_resources || []).map((res, idx) => (
                  <div
                    key={res.resource_id || idx}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#021227]">{res.title}</p>
                      <p className="text-xs text-[#667477]">
                        {res.provider} • {res.resource_type}
                        {res.cost_information ? ` • ${res.cost_information}` : ""}
                      </p>
                    </div>
                    {isSafeHttpUrl(res.original_url) && (
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="shrink-0 border-[#0D7377] text-[#0D7377] hover:bg-[#0D7377] hover:text-white"
                      >
                        <a
                          href={res.original_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`resource-link-${idx}`}
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Open</span>
                        </a>
                      </Button>
                    )}
                  </div>
                ))}

                {(!skill.learning_resources || skill.learning_resources.length === 0) &&
                  skill.source_links?.filter(isSafeHttpUrl).map((link, idx) => (
                    <Button
                      key={idx}
                      asChild
                      variant="outline"
                      className="border-[#0D7377] text-[#0D7377] hover:bg-[#0D7377] hover:text-white"
                    >
                      <a
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid={`resource-link-${idx}`}
                      >
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        <span>Official Documentation</span>
                      </a>
                    </Button>
                  ))}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-6 lg:col-span-4">
          <div className="surface-card p-6">
            <h3 className="font-display text-lg font-bold text-[#021227]">Source Attribution</h3>
            {(trend.source_attribution || []).length === 0 ? (
              <p className="mt-2 text-xs text-[#667477]">
                Catalog skill record; live external attributions appear after CIE ingestion.
              </p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {trend.source_attribution.map((src) => (
                  <li
                    key={src.source_id}
                    className="flex items-center justify-between rounded-lg bg-[#FAF8F3] px-3 py-2"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#021227]">
                      <Database className="h-3.5 w-3.5 text-[#0D7377]" aria-hidden="true" />
                      {src.source_name}
                    </span>
                    <span className="font-semibold text-[#0D7377] tabular-nums">
                      {src.signal_count} signals
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="surface-card p-6">
            <h3 className="font-display text-lg font-bold text-[#021227]">Learning Metadata</h3>
            <dl className="mt-4 divide-y divide-[#E1E5E2] text-sm">
              <div className="flex items-start gap-3 py-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-[#667477]">Average Duration</dt>
                  <dd className="font-semibold text-[#021227]">
                    {skill.avg_learning_duration || "Varies by depth"}
                  </dd>
                </div>
              </div>
              <div className="py-3">
                <dt className="text-xs text-[#667477]">Certification</dt>
                <dd className="font-semibold text-[#021227]">
                  {skill.certification_available ? "Available" : "Optional / Portfolio-based"}
                </dd>
              </div>
              <div className="py-3">
                <dt className="text-xs text-[#667477]">Last Updated</dt>
                <dd className="font-semibold text-[#021227]">
                  {formatIntelligenceTimestamp(skill.last_updated)}
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default SkillDetail;
