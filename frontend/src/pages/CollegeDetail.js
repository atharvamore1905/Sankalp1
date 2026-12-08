import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, ExternalLink, MapPin, Clock, IndianRupee, Star, BookOpen } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { API, isSafeHttpUrl } from "../lib/api";
import { Button } from "@/components/ui/button";
import { PageHeader, StatusBadge, LoadingState, ErrorState } from "@/components/ds";

const CollegeDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [college, setCollege] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const fetchCollege = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await axios.get(`${API}/jigyasa/colleges/${id}`);
        if (active) setCollege(res.data);
      } catch (err) {
        if (active) setError("Program or college could not be found.");
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchCollege();
    return () => {
      active = false;
    };
  }, [id]);

  const wrapperClass = user ? "space-y-6" : "container-shell py-8 space-y-6";

  if (loading) {
    return (
      <div className={wrapperClass}>
        <LoadingState cards={2} columns={2} label="Loading program details" />
      </div>
    );
  }

  if (error || !college) {
    return (
      <div className={wrapperClass}>
        <ErrorState
          title="College or course not found"
          message={error || "The requested catalog entry is unavailable."}
          onRetry={() => navigate("/jigyasa")}
        />
      </div>
    );
  }

  return (
    <div className={wrapperClass} data-testid="college-detail-page">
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
          eyebrow={`${college.type || "Program"} • ${college.mode || "Learning"}`}
          title={college.course_name}
          subtitle={college.institution}
          icon={BookOpen}
          titleTestId="college-title"
          meta={
            college.rating ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B7D3CE] bg-[#DCE9E6] px-3 py-1 text-xs font-semibold text-[#0D7377]">
                <Star className="h-3.5 w-3.5 fill-[#0D7377] text-[#0D7377]" aria-hidden="true" />
                <span>{college.rating} Rating</span>
              </span>
            ) : null
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <section className="surface-card p-6">
            <h2 className="font-display text-xl font-bold text-[#021227]">About This Course</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#667477] sm:text-base">
              {college.description}
            </p>
          </section>

          <section className="surface-card p-6">
            <h2 className="font-display text-xl font-bold text-[#021227]">Skills Covered</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {college.skills_covered?.map((skill, idx) => (
                <StatusBadge key={idx} variant="navy" data-testid={`skill-badge-${idx}`}>
                  {skill}
                </StatusBadge>
              ))}
            </div>
          </section>

          <section className="surface-card p-6">
            <h2 className="font-display text-xl font-bold text-[#021227]">Career Roles</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {college.career_roles?.map((role, idx) => (
                <StatusBadge key={idx} variant="teal" data-testid={`role-badge-${idx}`}>
                  {role}
                </StatusBadge>
              ))}
            </div>
          </section>

          {college.link && isSafeHttpUrl(college.link) && (
            <div className="surface-card p-6">
              <Button
                asChild
                variant="outline"
                className="border-[#0D7377] text-[#0D7377] hover:bg-[#0D7377] hover:text-white"
              >
                <a
                  href={college.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="external-link"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>Visit Official Website</span>
                </a>
              </Button>
            </div>
          )}
        </div>

        <aside className="lg:col-span-4">
          <div className="surface-card p-6">
            <h3 className="font-display text-lg font-bold text-[#021227]">Quick Info</h3>
            <dl className="mt-4 divide-y divide-[#E1E5E2] text-sm">
              <div className="flex items-start gap-3 py-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-[#667477]">Duration</dt>
                  <dd className="font-semibold text-[#021227]">{college.duration}</dd>
                </div>
              </div>
              <div className="flex items-start gap-3 py-3">
                <IndianRupee className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-[#667477]">Fees</dt>
                  <dd className="font-semibold text-[#021227] tabular-nums">
                    ₹{college.fees?.toLocaleString()}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3 py-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-[#667477]">Mode</dt>
                  <dd className="font-semibold text-[#021227]">{college.mode}</dd>
                </div>
              </div>
              <div className="py-3">
                <dt className="text-xs text-[#667477]">Program Type</dt>
                <dd className="font-semibold text-[#021227]">{college.type}</dd>
              </div>
              {college.city && (
                <div className="flex items-start gap-3 py-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                  <div>
                    <dt className="text-xs text-[#667477]">City</dt>
                    <dd className="font-semibold text-[#021227]">{college.city}</dd>
                  </div>
                </div>
              )}
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default CollegeDetail;
