import { useState, useRef, useEffect } from "react";
import axios from "axios";
import {
  Brain,
  Send,
  Loader2,
  Download,
  Sparkles,
  CheckCircle2,
  Compass,
  Award,
  Layers,
  Clock,
  ArrowRight,
  MessageSquare,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";
import { API } from "../lib/api";
import { formatApiError } from "../lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ds";

function FormattedCounselorMessage({ text }) {
  const lines = String(text || "").split("\n");

  const renderInlineBold = (line) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return (
          <strong key={idx} className="font-semibold text-[#021227]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-[#021227]">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed.startsWith("•") || trimmed.startsWith("- ")) {
          const cleanLine = trimmed.replace(/^[•-]\s*/, "");
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D7377]" />
              <span>{renderInlineBold(cleanLine)}</span>
            </div>
          );
        }
        return <p key={i}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

const STARTER_PROMPTS = [
  "Compare Data Analyst vs Data Scientist career paths",
  "Suggest a 6-month learning plan for Cloud Engineering",
  "How should I prepare for Full-Stack Developer interviews?",
];

const Margadarshak = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("form");
  const [formData, setFormData] = useState({
    marks_10th: "",
    marks_12th: "",
    gpa: "",
    backlogs: "",
    domain: "",
    budget: "",
    time_availability: "",
    future_goals: "",
  });
  const [formError, setFormError] = useState("");
  const [recommendations, setRecommendations] = useState(null);
  const [roadmap, setRoadmap] = useState(null);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);

  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [sessionId] = useState(`session_${Date.now()}`);
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [chatMessages, chatLoading]);

  const handleInputChange = (e) => {
    setFormError("");
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleFillDemoData = () => {
    setFormError("");
    setFormData({
      marks_10th: "88",
      marks_12th: "84",
      gpa: "8.2",
      backlogs: "0",
      domain: "Data Science & Machine Learning",
      budget: "50000",
      time_availability: "6 months",
      future_goals:
        "Aspiring AI/ML Engineer aiming to build real-world intelligent systems and scalable pipelines.",
    });
    toast.success("Loaded sample profile data!");
  };

  const buildValidatedPayload = () => {
    const m10 = parseFloat(formData.marks_10th);
    const m12 = parseFloat(formData.marks_12th);
    const gpa = parseFloat(formData.gpa);
    const backlogs = parseInt(formData.backlogs === "" ? "0" : formData.backlogs, 10);
    const domain = formData.domain.trim();

    if (Number.isNaN(m10) || m10 < 0 || m10 > 100) {
      setFormError("Please enter valid 10th marks between 0 and 100.");
      return null;
    }
    if (Number.isNaN(m12) || m12 < 0 || m12 > 100) {
      setFormError("Please enter valid 12th marks between 0 and 100.");
      return null;
    }
    if (Number.isNaN(gpa) || gpa < 0 || gpa > 10) {
      setFormError("Please enter a valid GPA / CGPA between 0 and 10.");
      return null;
    }
    if (Number.isNaN(backlogs) || backlogs < 0 || backlogs > 50) {
      setFormError("Please enter active backlogs (0 or higher).");
      return null;
    }
    if (!domain) {
      setFormError("Please specify your preferred career domain or field.");
      return null;
    }

    const payload = {
      marks_10th: m10,
      marks_12th: m12,
      gpa,
      backlogs,
      domain,
    };

    if (formData.budget !== "" && !Number.isNaN(parseFloat(formData.budget))) {
      payload.budget = parseFloat(formData.budget);
    }
    if (formData.time_availability.trim()) {
      payload.time_availability = formData.time_availability.trim();
    }
    if (formData.future_goals.trim()) {
      payload.future_goals = formData.future_goals.trim();
    }
    return payload;
  };

  const handleRecommendation = async () => {
    const payload = buildValidatedPayload();
    if (!payload) {
      toast.error("Please fill in your academic details and preferred domain.");
      return;
    }

    setLoading(true);
    try {
      const res = await axios.post(`${API}/margadarshak/recommend`, payload, {
        withCredentials: true,
      });
      setRecommendations(res.data);
      setActiveTab("results");
    } catch (error) {
      const msg = formatApiError(
        error,
        "Failed to generate recommendations. Please check your inputs."
      );
      setFormError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRoadmap = async (overrideDomain = null) => {
    let payload;
    if (overrideDomain) {
      payload = {
        marks_10th: parseFloat(formData.marks_10th) || 80,
        marks_12th: parseFloat(formData.marks_12th) || 80,
        gpa: parseFloat(formData.gpa) || 7.5,
        backlogs: parseInt(formData.backlogs || "0", 10) || 0,
        domain: overrideDomain,
      };
    } else {
      payload = buildValidatedPayload();
      if (!payload) {
        toast.error("Please fill in your academic details and preferred domain.");
        return;
      }
    }

    setLoading(true);
    try {
      const res = await axios.post(`${API}/margadarshak/roadmap`, payload, {
        withCredentials: true,
      });
      setRoadmap(res.data);
      setActiveTab("roadmap");
    } catch (error) {
      const msg = formatApiError(
        error,
        "Failed to generate roadmap. Please check your inputs."
      );
      setFormError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const sendChatMessage = async (textToSend) => {
    const clean = textToSend.trim();
    if (!clean || chatLoading) return;

    const userMessage = { role: "user", content: clean };
    setChatMessages((prev) => [...prev, userMessage]);
    setChatInput("");
    setChatLoading(true);

    try {
      const res = await axios.post(
        `${API}/margadarshak/chat`,
        {
          message: clean,
          session_id: sessionId,
        },
        { withCredentials: true }
      );

      const aiMessage = {
        role: "assistant",
        content: res.data.response,
        provider: res.data.provider,
        limit_reached: res.data.limit_reached,
      };
      setChatMessages((prev) => [...prev, aiMessage]);
    } catch (error) {
      setChatMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: formatApiError(
            error,
            "Sorry, I encountered an error consulting career intelligence. Please try again."
          ),
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleImportToUnnati = async () => {
    if (!roadmap || !user) return;
    setImporting(true);
    try {
      const res = await axios.post(
        `${API}/unnati/${user.id}/import-roadmap`,
        { roadmap },
        { withCredentials: true }
      );
      toast.success(`Successfully imported ${res.data.count} items to UNNATI!`);
    } catch (error) {
      toast.error(formatApiError(error, "Failed to import roadmap. Please try again."));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="margadarshak-page">
      <PageHeader
        eyebrow="Margadarshak • Career Guidance"
        title="MARGADARSHAK"
        subtitle="Combine deterministic eligibility scoring, structured 4-stage roadmaps, and AI career counseling."
        icon={Brain}
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList
          className="grid h-auto w-full grid-cols-2 gap-1.5 rounded-xl border border-[#E1E5E2] bg-white p-1.5 sm:inline-flex sm:w-auto sm:grid-cols-4"
          data-testid="margadarshak-tabs"
        >
          <TabsTrigger
            value="form"
            data-testid="tab-form"
            className="rounded-lg px-4 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
          >
            Career Form
          </TabsTrigger>
          <TabsTrigger
            value="chat"
            data-testid="tab-chat"
            className="rounded-lg px-4 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
          >
            AI Counselor
          </TabsTrigger>
          <TabsTrigger
            value="results"
            disabled={!recommendations}
            data-testid="tab-results"
            className="rounded-lg px-4 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
          >
            Recommendations
          </TabsTrigger>
          <TabsTrigger
            value="roadmap"
            disabled={!roadmap}
            data-testid="tab-roadmap"
            className="rounded-lg px-4 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
          >
            Roadmap
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: CAREER PROFILE FORM */}
        <TabsContent value="form" data-testid="form-content" className="mt-5">
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="surface-card p-6 lg:col-span-8 space-y-6">
              <div className="flex flex-col justify-between gap-3 border-b border-[#E1E5E2] pb-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#021227]">
                    Tell Us About Your Profile
                  </h2>
                  <p className="mt-0.5 text-sm text-[#667477]">
                    Enter academic history, target domain, budget, and timeline for deterministic scoring.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleFillDemoData}
                  className="shrink-0 border-[#B7D3CE] bg-[#DCE9E6] text-[#0D7377] hover:bg-[#CFE1DD]"
                  data-testid="btn-fill-demo-data"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Fill Sample Profile</span>
                </Button>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#F0C1BF] bg-[#FCECEB] px-4 py-3 text-sm font-medium text-[#A22C28]"
                >
                  {formError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="marks_10th">10th Marks (%)</Label>
                  <Input
                    id="marks_10th"
                    name="marks_10th"
                    type="number"
                    min="0"
                    max="100"
                    placeholder="e.g. 88"
                    value={formData.marks_10th}
                    onChange={handleInputChange}
                    data-testid="input-marks-10th"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="marks_12th">12th Marks (%)</Label>
                  <Input
                    id="marks_12th"
                    name="marks_12th"
                    type="number"
                    min="0"
                    max="100"
                    placeholder="e.g. 84"
                    value={formData.marks_12th}
                    onChange={handleInputChange}
                    data-testid="input-marks-12th"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="gpa">GPA / CGPA (out of 10)</Label>
                  <Input
                    id="gpa"
                    name="gpa"
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    placeholder="e.g. 8.2"
                    value={formData.gpa}
                    onChange={handleInputChange}
                    data-testid="input-gpa"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="backlogs">Active Backlogs</Label>
                  <Input
                    id="backlogs"
                    name="backlogs"
                    type="number"
                    min="0"
                    max="50"
                    placeholder="0"
                    value={formData.backlogs}
                    onChange={handleInputChange}
                    data-testid="input-backlogs"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="domain">Preferred Domain / Field</Label>
                  <Input
                    id="domain"
                    name="domain"
                    placeholder="e.g., Data Science, Web Development, Cloud Computing"
                    value={formData.domain}
                    onChange={handleInputChange}
                    data-testid="input-domain"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="budget">Upskilling Budget (₹)</Label>
                  <Input
                    id="budget"
                    name="budget"
                    type="number"
                    min="0"
                    placeholder="e.g. 50000"
                    value={formData.budget}
                    onChange={handleInputChange}
                    data-testid="input-budget"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="time_availability">Time Available</Label>
                  <Input
                    id="time_availability"
                    name="time_availability"
                    placeholder="e.g., 6 months, 1 year"
                    value={formData.time_availability}
                    onChange={handleInputChange}
                    data-testid="input-time"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="future_goals">Future Aspirations &amp; Interests</Label>
                  <Textarea
                    id="future_goals"
                    name="future_goals"
                    rows={3}
                    placeholder="Describe your career goals, target companies, or preferred roles..."
                    value={formData.future_goals}
                    onChange={handleInputChange}
                    data-testid="input-goals"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                <Button
                  type="button"
                  onClick={handleRecommendation}
                  disabled={loading}
                  className="bg-[#0D7377] text-white hover:bg-[#0A5C60]"
                  data-testid="btn-recommend"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Compass className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Get Recommendations</span>
                </Button>
                <Button
                  type="button"
                  onClick={() => handleRoadmap(null)}
                  disabled={loading}
                  variant="outline"
                  className="border-[#021227] bg-white text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
                  data-testid="btn-roadmap"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Layers className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Generate 4-Stage Roadmap</span>
                </Button>
              </div>
            </div>

            {/* Guidance Context Panel */}
            <aside className="space-y-4 lg:col-span-4">
              <div className="surface-card p-6 space-y-4">
                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0D7377]">
                  How Scoring Works
                </span>
                <h3 className="font-display text-lg font-bold text-[#021227]">
                  Deterministic Career Evaluation
                </h3>
                <p className="text-sm leading-relaxed text-[#667477]">
                  Margadarshak evaluates every role in the catalog against your academic eligibility, interest domain alignment, skill coverage, and location fit.
                </p>
                <ul className="space-y-2.5 border-t border-[#E1E5E2] pt-4 text-xs text-[#2E3B3F]">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                    <span>Returns your top 3 ranked career matches with match scores.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                    <span>Builds a 4-stage roadmap: Foundation, Learning, Projects, and Job Preparation.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377]" aria-hidden="true" />
                    <span>Imports directly into Unnati for live milestone tracking.</span>
                  </li>
                </ul>
              </div>
            </aside>
          </div>
        </TabsContent>

        {/* TAB 2: AI COUNSELOR */}
        <TabsContent value="chat" data-testid="chat-content" className="mt-5">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Conversational Workspace */}
            <div className="surface-card flex h-[620px] flex-col overflow-hidden lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1E5E2] bg-[#FAF8F3] px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0D7377] text-white">
                    <Brain className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#021227]">
                      Margdarshak Career Counselor
                    </p>
                    <p className="text-[11px] text-[#667477]">
                      Guided by Sankalp catalog &amp; AI intelligence
                    </p>
                  </div>
                </div>
                {user?.is_guest && (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#B7D3CE] bg-[#DCE9E6] px-3 py-1 text-xs font-semibold text-[#0D7377]"
                    data-testid="chat-sandbox-notice"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#0D7377]" aria-hidden="true" />
                    <span>Guest Limit: 5 questions / session</span>
                  </span>
                )}
              </div>

              <div
                className="flex-1 space-y-4 overflow-y-auto p-5 sankalp-scroll bg-[#F5F2EA]/50"
                data-testid="chat-messages"
              >
                {chatMessages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center px-4">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#DCE9E6] text-[#0D7377]">
                      <MessageSquare className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#021227]">
                      Ask your career counselor
                    </h3>
                    <p className="mt-1 max-w-md text-sm text-[#667477]">
                      Explore role comparisons, skill sequencing, portfolio projects, or interview preparation strategies.
                    </p>
                    <div className="mt-5 flex flex-wrap justify-center gap-2">
                      {STARTER_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => sendChatMessage(prompt)}
                          className="rounded-full border border-[#B7D3CE] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0D7377] transition-colors hover:bg-[#DCE9E6]/60"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  chatMessages.map((msg, idx) => {
                    const isUser = msg.role === "user";
                    return (
                      <div
                        key={idx}
                        data-testid={`chat-message-${idx}`}
                        className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={
                            isUser
                              ? "max-w-[82%] rounded-2xl rounded-br-sm bg-[#0D7377] px-4 py-3 text-sm text-white shadow-soft"
                              : "max-w-[88%] rounded-2xl rounded-bl-sm border border-[#E1E5E2] bg-white px-5 py-4 shadow-soft"
                          }
                        >
                          <div className="mb-1 flex items-center justify-between gap-3">
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider ${
                                isUser ? "text-[#DCE9E6]" : "text-[#0D7377]"
                              }`}
                            >
                              {isUser ? "You" : "Margadarshak"}
                            </span>
                            {!isUser && msg.provider && (
                              <span className="text-[10px] font-medium text-[#667477]">
                                {msg.provider}
                              </span>
                            )}
                          </div>
                          {isUser ? (
                            <p className="leading-relaxed">{msg.content}</p>
                          ) : (
                            <FormattedCounselorMessage text={msg.content} />
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                {chatLoading && (
                  <div className="flex justify-start">
                    <div className="flex items-center gap-2 rounded-2xl border border-[#E1E5E2] bg-white px-4 py-3 text-sm text-[#667477] shadow-soft">
                      <Loader2 className="h-4 w-4 animate-spin text-[#0D7377]" aria-hidden="true" />
                      <span>Consulting career intelligence...</span>
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendChatMessage(chatInput);
                }}
                className="flex items-center gap-2.5 border-t border-[#E1E5E2] bg-white p-4"
              >
                <Input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask Margadarshak anything (e.g. How to break into Data Science?)"
                  aria-label="Ask Margadarshak a career question"
                  className="h-11 bg-[#FAF8F3] border-[#E1E5E2]"
                  data-testid="chat-input"
                />
                <Button
                  type="submit"
                  disabled={chatLoading || !chatInput.trim()}
                  className="h-11 bg-[#0D7377] px-5 text-white hover:bg-[#0A5C60]"
                  data-testid="btn-send-chat"
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </Button>
              </form>
            </div>

            <aside className="space-y-4 lg:col-span-4">
              <div className="surface-card p-5 space-y-3">
                <h3 className="font-display text-lg font-bold text-[#021227]">
                  Suggested Topics
                </h3>
                <p className="text-xs text-[#667477]">
                  Click any prompt to ask the counselor directly:
                </p>
                <div className="space-y-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendChatMessage(prompt)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] px-3.5 py-2.5 text-left text-xs font-medium text-[#021227] transition-colors hover:border-[#0D7377]/45 hover:bg-[#DCE9E6]/50"
                    >
                      <span>{prompt}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#0D7377]" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        </TabsContent>

        {/* TAB 3: TOP RECOMMENDATIONS */}
        <TabsContent value="results" data-testid="results-content" className="mt-5">
          {recommendations ? (
            <div className="space-y-5">
              {recommendations.market_intelligence_notice && (
                <div
                  role="status"
                  className="rounded-xl border border-[#F2D59B] bg-[#FEF6E6]/85 px-4 py-3 text-xs font-medium text-[#7D490E]"
                >
                  {recommendations.market_intelligence_notice}
                </div>
              )}

              <div className="surface-card flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0D7377]">
                    Top Career Suggestions
                  </span>
                  <h2 className="font-display text-2xl font-bold text-[#021227]">
                    Recommended Roles for Your Profile
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    variant={recommendations.market_intelligence_available ? "teal" : "neutral"}
                  >
                    {recommendations.market_intelligence_available
                      ? "Live CIE Market Evidence Active"
                      : "Catalog Baseline Mode"}
                  </StatusBadge>
                  {recommendations.academic_score !== undefined && (
                    <StatusBadge variant="teal" icon={Award}>
                      Academic Eligibility Score: {recommendations.academic_score} / 10
                    </StatusBadge>
                  )}
                </div>
              </div>

              <div className="grid gap-5 lg:grid-cols-3">
                {recommendations.recommendations.map((rec, idx) => {
                  const exp = rec.explanation || {};
                  const mkt = rec.market_demand || {};
                  return (
                    <article
                      key={idx}
                      data-testid={`recommendation-${idx}`}
                      className="surface-card flex flex-col justify-between p-6 border-t-4 border-t-[#0D7377]"
                    >
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-full bg-[#0D7377] px-3 py-1 text-xs font-bold text-white tabular-nums">
                            {rec.match_percentage}% Personal Fit
                          </span>
                          <StatusBadge
                            variant={rec.job.demand_level === "High" ? "teal" : "neutral"}
                          >
                            {rec.job.demand_level} Demand
                          </StatusBadge>
                        </div>

                        <div>
                          <h3 className="font-display text-xl font-bold text-[#021227]">
                            {rec.job.job_title}
                          </h3>
                          <p className="mt-0.5 text-xs font-medium text-[#667477]">
                            {rec.job.category}
                          </p>
                        </div>

                        <div className="flex items-center justify-between rounded-xl bg-[#FAF8F3] px-3.5 py-2.5 text-sm">
                          <span className="text-[#667477]">Avg. Salary</span>
                          <span className="font-bold text-[#021227] tabular-nums">
                            ₹{(rec.job.avg_salary / 100000).toFixed(1)}L / yr
                          </span>
                        </div>

                        {exp.why_relevant && (
                          <div className="rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] p-3 text-xs leading-relaxed text-[#2E3B3F]">
                            <p className="font-semibold text-[#021227] mb-1">Why Relevant</p>
                            <p>{exp.why_relevant}</p>
                          </div>
                        )}

                        {mkt.supporting_evidence && (
                          <div className="rounded-xl border border-[#B7D3CE] bg-[#DCE9E6]/40 p-3 text-xs text-[#021227]">
                            <p className="font-semibold text-[#0D7377] mb-1">
                              Market Evidence
                              {mkt.avg_skill_demand_score ? ` (Avg Skill Score ${mkt.avg_skill_demand_score}/100)` : ""}
                            </p>
                            <p className="text-[#2E3B3F]">{mkt.supporting_evidence}</p>
                          </div>
                        )}

                        <div className="space-y-2 text-xs">
                          {exp.possessed_skills?.length > 0 && (
                            <div>
                              <span className="font-semibold text-[#0D7377]">
                                Skills You Possess:{" "}
                              </span>
                              <span className="text-[#2E3B3F]">
                                {exp.possessed_skills.join(", ")}
                              </span>
                            </div>
                          )}
                          {exp.missing_skills?.length > 0 && (
                            <div>
                              <span className="font-semibold text-[#9A5B13]">
                                Skills to Build:{" "}
                              </span>
                              <span className="text-[#2E3B3F]">
                                {exp.missing_skills.join(", ")}
                              </span>
                            </div>
                          )}
                        </div>

                        {exp.suggested_learning_sequence?.length > 0 && (
                          <div className="border-t border-[#E1E5E2] pt-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667477] mb-1.5">
                              Suggested Learning Sequence
                            </p>
                            <ol className="space-y-1 text-xs text-[#2E3B3F]">
                              {exp.suggested_learning_sequence.slice(0, 3).map((st) => (
                                <li key={st.step}>
                                  <strong className="text-[#021227]">
                                    {st.step}. {st.skill}
                                  </strong>
                                  {st.recommended_course ? ` — ${st.recommended_course}` : ""}
                                </li>
                              ))}
                            </ol>
                          </div>
                        )}
                      </div>

                      <div className="mt-5 pt-3 border-t border-[#E1E5E2]">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => handleRoadmap(rec.job.job_title)}
                          className="w-full border-[#021227] bg-white text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
                        >
                          <span>Build Roadmap for Role</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            <EmptyState
              icon={Compass}
              title="No recommendations generated yet"
              description="Complete the Career Form and click Get Recommendations."
            />
          )}
        </TabsContent>

        {/* TAB 4: 4-STAGE ROADMAP */}
        <TabsContent value="roadmap" data-testid="roadmap-content" className="mt-5">
          {roadmap ? (
            <div className="space-y-6">
              <div className="surface-card flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0D7377]">
                    Personalized 4-Stage Plan
                  </span>
                  <h2 className="mt-1 font-display text-2xl font-bold text-[#021227]">
                    Career Roadmap: {roadmap.career}
                  </h2>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-[#667477]">
                    <Clock className="h-4 w-4 text-[#0D7377]" aria-hidden="true" />
                    <span>Total Duration: {roadmap.total_duration_months} months</span>
                  </p>
                </div>

                <Button
                  onClick={handleImportToUnnati}
                  disabled={importing}
                  data-testid="btn-import-to-unnati"
                  className="bg-[#0D7377] text-white hover:bg-[#0A5C60]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{importing ? "Importing..." : "Import to UNNATI"}</span>
                </Button>
              </div>

              <div className="relative space-y-5 pl-6 before:absolute before:bottom-3 before:left-2.5 before:top-3 before:w-0.5 before:bg-[#B7D3CE]">
                {roadmap.levels.map((level, idx) => (
                  <div
                    key={idx}
                    data-testid={`roadmap-level-${idx}`}
                    className="surface-card relative p-6"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute -left-[22px] top-7 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-[#0D7377]"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1E5E2] pb-3">
                      <h3 className="font-display text-xl font-bold text-[#021227]">
                        {level.level}
                      </h3>
                      <StatusBadge variant="teal" icon={Clock}>
                        {level.duration_weeks} weeks
                      </StatusBadge>
                    </div>

                    <div className="mt-4 grid gap-5 md:grid-cols-3">
                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-[#021227]">
                          Skills to Learn
                        </h4>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {level.skills.map((skill, sidx) => (
                            <StatusBadge key={sidx} variant="teal">
                              {skill}
                            </StatusBadge>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-[#021227]">
                          Courses
                        </h4>
                        <ul className="mt-2 space-y-1.5 text-sm text-[#2E3B3F]">
                          {level.courses.map((course, cidx) => (
                            <li key={cidx} className="flex items-start gap-2">
                              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D7377]" />
                              <span>{course}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-[#021227]">
                          Projects
                        </h4>
                        <ul className="mt-2 space-y-1.5 text-sm text-[#2E3B3F]">
                          {level.projects.map((proj, pidx) => (
                            <li key={pidx} className="flex items-start gap-2">
                              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#021227]" />
                              <span>{proj}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState
              icon={Layers}
              title="No roadmap generated yet"
              description="Complete the Career Form and click Generate 4-Stage Roadmap."
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Margadarshak;
