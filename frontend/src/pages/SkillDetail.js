import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, ExternalLink, Clock, BookOpen, Award } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { API, isSafeHttpUrl } from "../lib/api";
import { Button } from "@/components/ui/button";
import { PageHeader, StatusBadge, LoadingState, ErrorState } from "@/components/ds";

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
        const res = await axios.get(`${API}/jigyasa/skills/${id}`);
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
        <LoadingState cards={2} columns={2} label="Loading skill details" />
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
          subtitle={`Difficulty: ${skill.difficulty_level} • Estimated learning time: ${skill.avg_learning_duration}`}
          icon={Award}
          titleTestId="skill-title"
          meta={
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
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <section className="surface-card p-6">
            <h2 className="font-display text-xl font-bold text-[#021227]">About This Skill</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#667477] sm:text-base">
              {skill.description}
            </p>
          </section>

          <section className="surface-card p-6">
            <h2 className="font-display text-xl font-bold text-[#021227]">Relevant Job Roles</h2>
            <div className="mt-3 space-y-2.5">
              {skill.relevant_roles?.map((role, idx) => (
                <div
                  key={idx}
                  data-testid={`role-item-${idx}`}
                  className="flex items-center gap-3 rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] px-4 py-3 text-sm font-medium text-[#021227]"
                >
                  <BookOpen className="h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                  <span>{role}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="surface-card p-6">
            <h2 className="font-display text-xl font-bold text-[#021227]">Related Tools</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {skill.tools_related?.map((tool, idx) => (
                <StatusBadge key={idx} variant="navy" data-testid={`tool-badge-${idx}`}>
                  {tool}
                </StatusBadge>
              ))}
            </div>
          </section>

          {skill.source_links && skill.source_links.some(isSafeHttpUrl) && (
            <section className="surface-card p-6">
              <h2 className="font-display text-xl font-bold text-[#021227]">Learning Resources</h2>
              <div className="mt-3 flex flex-wrap gap-3">
                {skill.source_links.filter(isSafeHttpUrl).map((link, idx) => (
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
                      <span>Learn More</span>
                    </a>
                  </Button>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="lg:col-span-4">
          <div className="surface-card p-6">
            <h3 className="font-display text-lg font-bold text-[#021227]">Learning Path</h3>
            <dl className="mt-4 divide-y divide-[#E1E5E2] text-sm">
              <div className="flex items-start gap-3 py-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-[#667477]">Average Duration</dt>
                  <dd className="font-semibold text-[#021227]">{skill.avg_learning_duration}</dd>
                </div>
              </div>
              <div className="py-3">
                <dt className="text-xs text-[#667477]">Certification</dt>
                <dd className="font-semibold text-[#021227]">
                  {skill.certification_available ? "Available" : "Not Required"}
                </dd>
              </div>
              <div className="py-3">
                <dt className="text-xs text-[#667477]">Difficulty</dt>
                <dd className="font-semibold text-[#021227]">{skill.difficulty_level}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default SkillDetail;
