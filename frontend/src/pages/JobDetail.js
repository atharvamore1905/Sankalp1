import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, MapPin, IndianRupee, Clock, TrendingUp, Building, Briefcase } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { API } from "../lib/api";
import { Button } from "@/components/ui/button";
import { PageHeader, StatusBadge, LoadingState, ErrorState } from "@/components/ds";

const JobDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const fetchJob = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await axios.get(`${API}/jigyasa/jobs/${id}`);
        if (active) setJob(res.data);
      } catch (err) {
        if (active) setError("Job role could not be found.");
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchJob();
    return () => {
      active = false;
    };
  }, [id]);

  const wrapperClass = user ? "space-y-6" : "container-shell py-8 space-y-6";

  if (loading) {
    return (
      <div className={wrapperClass}>
        <LoadingState cards={2} columns={2} label="Loading job details" />
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className={wrapperClass}>
        <ErrorState
          title="Job role not found"
          message={error || "The requested role is unavailable."}
          onRetry={() => navigate("/jigyasa")}
        />
      </div>
    );
  }

  return (
    <div className={wrapperClass} data-testid="job-detail-page">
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
          eyebrow={job.category}
          title={job.job_title}
          subtitle={`Average compensation: ₹${(job.avg_salary / 100000).toFixed(1)}L / year • Time to employable: ${job.duration_to_employable}`}
          icon={Briefcase}
          titleTestId="job-title"
          meta={
            <StatusBadge variant={job.demand_level === "High" ? "teal" : "neutral"} icon={TrendingUp}>
              {job.demand_level} Demand
            </StatusBadge>
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <section className="surface-card p-6">
            <h2 className="font-display text-xl font-bold text-[#021227]">Career Progression</h2>
            <div className="mt-3 rounded-xl border-l-4 border-[#0D7377] bg-[#FAF8F3] px-4 py-3 text-sm font-medium text-[#021227]">
              {job.career_path_summary}
            </div>
          </section>

          <section className="surface-card p-6">
            <h2 className="font-display text-xl font-bold text-[#021227]">Entry Requirements</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#667477] sm:text-base">
              {job.entry_requirements}
            </p>
          </section>

          <section className="surface-card p-6">
            <h2 className="font-display text-xl font-bold text-[#021227]">Skills Required</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {job.skills_required?.map((skill, idx) => (
                <StatusBadge key={idx} variant="navy" data-testid={`skill-badge-${idx}`}>
                  {skill}
                </StatusBadge>
              ))}
            </div>
          </section>

          <section className="surface-card p-6">
            <h2 className="font-display text-xl font-bold text-[#021227]">Top Companies Hiring</h2>
            <div className="mt-3 space-y-2.5">
              {job.top_companies?.map((company, idx) => (
                <div
                  key={idx}
                  data-testid={`company-item-${idx}`}
                  className="flex items-center gap-3 rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] px-4 py-3 text-sm font-medium text-[#021227]"
                >
                  <Building className="h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                  <span>{company}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="lg:col-span-4">
          <div className="surface-card p-6">
            <h3 className="font-display text-lg font-bold text-[#021227]">Job Overview</h3>
            <dl className="mt-4 divide-y divide-[#E1E5E2] text-sm">
              <div className="flex items-start gap-3 py-3">
                <IndianRupee className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-[#667477]">Average Salary</dt>
                  <dd className="font-semibold text-[#021227] tabular-nums">
                    ₹{(job.avg_salary / 100000).toFixed(1)}L / year
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3 py-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-[#667477]">Time to Employable</dt>
                  <dd className="font-semibold text-[#021227]">{job.duration_to_employable}</dd>
                </div>
              </div>
              <div className="flex items-start gap-3 py-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-[#667477]">Available in Cities</dt>
                  <dd className="font-semibold text-[#021227]">{job.city?.join(", ")}</dd>
                </div>
              </div>
              <div className="flex items-start gap-3 py-3">
                <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-[#667477]">Demand Level</dt>
                  <dd className="font-semibold text-[#021227]">{job.demand_level}</dd>
                </div>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default JobDetail;
