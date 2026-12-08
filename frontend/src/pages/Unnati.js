import { useState, useEffect, useMemo } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  TrendingUp,
  Plus,
  Calendar,
  Target,
  CheckCircle2,
  Circle,
  Clock,
  Edit,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { API } from "../lib/api";
import { formatApiError } from "../lib/errors";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PageHeader,
  StatCard,
  StatusBadge,
  GuestBanner,
  LoadingState,
  EmptyState,
} from "@/components/ds";
import { cn } from "@/lib/utils";

const Unnati = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [progressData, setProgressData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [newGoal, setNewGoal] = useState({
    title: "",
    description: "",
    start_date: "",
    due_date: "",
  });
  const [editGoal, setEditGoal] = useState({
    title: "",
    description: "",
    start_date: "",
    due_date: "",
  });

  useEffect(() => {
    if (!user) {
      navigate("/signin");
      return;
    }
    fetchProgress();
  }, [user]);

  const fetchProgress = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/unnati/${user.id}`, {
        withCredentials: true,
      });
      setProgressData(res.data);
    } catch (error) {
      toast.error(formatApiError(error, "Unable to load your progress items."));
    } finally {
      setLoading(false);
    }
  };

  const toIsoOrUndefined = (dateStr) => {
    if (!dateStr || !dateStr.trim()) return undefined;
    return `${dateStr}T00:00:00Z`;
  };

  const handleAddGoal = async (e) => {
    e?.preventDefault();
    if (!newGoal.title.trim()) {
      toast.error("Please enter a goal title.");
      return;
    }
    try {
      await axios.post(
        `${API}/unnati/${user.id}/add-goal`,
        {
          title: newGoal.title.trim(),
          description: newGoal.description.trim(),
          start_date: toIsoOrUndefined(newGoal.start_date),
          due_date: toIsoOrUndefined(newGoal.due_date),
        },
        { withCredentials: true }
      );
      setNewGoal({ title: "", description: "", start_date: "", due_date: "" });
      setDialogOpen(false);
      toast.success("Goal created.");
      fetchProgress();
    } catch (error) {
      toast.error(formatApiError(error, "Failed to create goal."));
    }
  };

  const openEditModal = (item) => {
    setSelectedItem(item);
    setEditGoal({
      title: item.title || "",
      description: item.description || "",
      start_date: item.start_date ? String(item.start_date).slice(0, 10) : "",
      due_date: item.due_date ? String(item.due_date).slice(0, 10) : "",
    });
    setEditDialogOpen(true);
  };

  const handleSaveEditGoal = async (e) => {
    e?.preventDefault();
    if (!selectedItem || !editGoal.title.trim()) return;
    try {
      await axios.post(
        `${API}/unnati/${user.id}/update-goal?goal_id=${encodeURIComponent(selectedItem.id)}`,
        {
          title: editGoal.title.trim(),
          description: editGoal.description.trim(),
          start_date: toIsoOrUndefined(editGoal.start_date),
          due_date: toIsoOrUndefined(editGoal.due_date),
        },
        { withCredentials: true }
      );
      setEditDialogOpen(false);
      setSelectedItem(null);
      toast.success("Goal updated.");
      fetchProgress();
    } catch (error) {
      toast.error(formatApiError(error, "Failed to update goal."));
    }
  };

  const handleUpdateProgress = async (itemId, status, percent) => {
    try {
      await axios.post(
        `${API}/unnati/${user.id}/update`,
        {
          item_id: itemId,
          status,
          percent_complete: percent,
        },
        { withCredentials: true }
      );
      fetchProgress();
    } catch (error) {
      toast.error(formatApiError(error, "Failed to update progress."));
    }
  };

  const handleDeleteGoal = async (goalId) => {
    if (!window.confirm("Are you sure you want to delete this goal?")) return;
    try {
      await axios.delete(`${API}/unnati/${user.id}/delete-goal/${goalId}`, {
        withCredentials: true,
      });
      toast.success("Goal deleted.");
      fetchProgress();
    } catch (error) {
      toast.error(formatApiError(error, "Failed to delete goal."));
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case "completed":
        return <CheckCircle2 className="h-5 w-5 text-[#0D7377]" aria-hidden="true" />;
      case "in_progress":
        return <Clock className="h-5 w-5 text-[#021227]" aria-hidden="true" />;
      default:
        return <Circle className="h-5 w-5 text-[#667477]" aria-hidden="true" />;
    }
  };

  const filteredItems = useMemo(() => {
    const all = progressData?.items || [];
    if (statusFilter === "all") return all;
    return all.filter((item) => item.status === statusFilter);
  }, [progressData, statusFilter]);

  const completionRate = progressData?.stats?.completion_rate || 0;

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Unnati • Progress Tracker"
          title="UNNATI"
          subtitle="Track milestones, imported roadmaps, and upcoming career deadlines."
          icon={TrendingUp}
        />
        <LoadingState cards={4} columns={2} label="Loading progress tracker" />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="unnati-page">
      <PageHeader
        eyebrow="Unnati • Progress Tracker"
        title="UNNATI"
        subtitle="Track milestones, imported roadmap modules, and custom career goals over time."
        icon={TrendingUp}
        actions={
          <>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button
                  className="bg-[#0D7377] font-semibold text-white hover:bg-[#0A5C60]"
                  data-testid="btn-add-goal"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Custom Goal</span>
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle className="font-display text-xl text-[#021227]">
                    Create Custom Goal
                  </DialogTitle>
                </DialogHeader>
                <form onSubmit={handleAddGoal} className="space-y-4 pt-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="title">Goal Title</Label>
                    <Input
                      id="title"
                      value={newGoal.title}
                      onChange={(e) => setNewGoal({ ...newGoal, title: e.target.value })}
                      placeholder="e.g., Complete SQL Analytics Project"
                      required
                      data-testid="input-goal-title"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                      id="description"
                      value={newGoal.description}
                      onChange={(e) => setNewGoal({ ...newGoal, description: e.target.value })}
                      rows={3}
                      placeholder="Key deliverables or learning focus..."
                      data-testid="input-goal-description"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="start_date">Start Date</Label>
                      <Input
                        id="start_date"
                        type="date"
                        value={newGoal.start_date}
                        onChange={(e) => setNewGoal({ ...newGoal, start_date: e.target.value })}
                        data-testid="input-start-date"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="due_date">Due Date</Label>
                      <Input
                        id="due_date"
                        type="date"
                        value={newGoal.due_date}
                        onChange={(e) => setNewGoal({ ...newGoal, due_date: e.target.value })}
                        data-testid="input-due-date"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setDialogOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      className="bg-[#0D7377] text-white hover:bg-[#0A5C60]"
                      data-testid="btn-submit-goal"
                    >
                      Create Goal
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>

            <Button
              variant="outline"
              onClick={() => navigate("/margadarshak")}
              className="border-[#021227] bg-white text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
              data-testid="btn-import-roadmap"
            >
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <span>Import from Roadmap</span>
            </Button>
          </>
        }
      />

      {user?.is_guest && (
        <GuestBanner
          testId="unnati-demo-banner"
          ctaTestId="btn-unnati-signup"
          title="Guest Mode Progress Sandbox"
          description="Update milestone statuses, create custom goals, or import roadmaps from Margadarshak. Changes reflect live in this session."
          onSignup={() => navigate("/signup")}
        />
      )}

      {/* Stats Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Completed"
          value={progressData?.stats?.completed || 0}
          hint="Finished milestones"
          icon={CheckCircle2}
          tone="teal"
          valueTestId="completed-count"
        />
        <StatCard
          label="In Progress"
          value={progressData?.stats?.in_progress || 0}
          hint="Currently active"
          icon={Clock}
          tone="navy"
          valueTestId="inprogress-count"
        />
        <StatCard
          label="Total Goals"
          value={progressData?.stats?.total || 0}
          hint="Imported & custom goals"
          icon={Target}
          tone="teal"
          valueTestId="total-count"
        />

        {/* Completion Ring Card */}
        <div className="surface-card flex items-center gap-4 p-5">
          <div className="h-14 w-14 shrink-0">
            <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
              <circle cx="50" cy="50" r="42" fill="none" stroke="#DCE9E6" strokeWidth="10" />
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke="#0D7377"
                strokeWidth="10"
                strokeDasharray={`${completionRate * 2.639} 264`}
                strokeLinecap="round"
                transform="rotate(-90 50 50)"
              />
            </svg>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#667477]">
              Completion Rate
            </p>
            <p className="mt-0.5 font-display text-2xl font-bold text-[#021227] tabular-nums">
              {completionRate}%
            </p>
            <p className="text-xs text-[#667477]">Overall progress</p>
          </div>
        </div>
      </div>

      {/* Upcoming Deadlines */}
      {progressData?.upcoming_deadlines && progressData.upcoming_deadlines.length > 0 && (
        <section className="surface-card p-6">
          <h2 className="font-display text-xl font-bold text-[#021227]">
            Upcoming Deadlines
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {progressData.upcoming_deadlines.map((item, idx) => (
              <div
                key={item.id || idx}
                data-testid={`deadline-${idx}`}
                className="flex items-start gap-3 rounded-xl border border-[#E1E5E2] bg-[#FAF8F3] p-4"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#DCE9E6] text-[#0D7377]">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="truncate font-sans text-sm font-semibold text-[#021227]">
                    {item.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#667477] tabular-nums">
                    Due: {new Date(item.due_date).toLocaleDateString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Progress Timeline & Milestones */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h2 className="font-display text-2xl font-bold text-[#021227]">
            Development Milestones
          </h2>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter milestones">
            {[
              { id: "all", label: "All" },
              { id: "in_progress", label: "In Progress" },
              { id: "not_started", label: "Not Started" },
              { id: "completed", label: "Completed" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  statusFilter === f.id
                    ? "border-[#0D7377] bg-[#0D7377] text-white"
                    : "border-[#E1E5E2] bg-white text-[#021227] hover:border-[#B7D3CE] hover:bg-[#DCE9E6]/60 hover:text-[#0D7377]"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <EmptyState
            icon={Target}
            title={
              progressData?.items?.length === 0
                ? "No milestones tracked yet"
                : "No milestones match this filter"
            }
            description="Create a custom goal or import a structured 4-stage roadmap from Margadarshak."
          />
        ) : (
          <div className="space-y-4">
            {filteredItems.map((item, idx) => (
              <article
                key={item.id || idx}
                data-testid={`progress-item-${idx}`}
                className="surface-card p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 shrink-0">{getStatusIcon(item.status)}</div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-lg font-bold text-[#021227]">
                          {item.title}
                        </h3>
                        <StatusBadge variant="neutral">
                          {String(item.type || "goal").replace("_", " ")}
                        </StatusBadge>
                      </div>
                      {item.description && (
                        <p className="mt-1 text-sm text-[#667477]">{item.description}</p>
                      )}
                    </div>
                  </div>

                  {item.type === "custom_goal" && (
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditModal(item)}
                        data-testid={`btn-edit-${idx}`}
                        aria-label={`Edit ${item.title}`}
                        className="text-[#0D7377] hover:bg-[#DCE9E6]/60"
                      >
                        <Edit className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteGoal(item.id)}
                        data-testid={`btn-delete-${idx}`}
                        aria-label={`Delete ${item.title}`}
                        className="text-[#A22C28] hover:bg-[#FCECEB]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <Progress value={item.percent_complete} className="h-2" />
                  <span className="w-12 text-right text-sm font-bold text-[#0D7377] tabular-nums">
                    {item.percent_complete}%
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:max-w-lg">
                  <Select
                    value={item.status}
                    onValueChange={(value) =>
                      handleUpdateProgress(item.id, value, item.percent_complete)
                    }
                  >
                    <SelectTrigger
                      data-testid={`status-select-${idx}`}
                      aria-label={`Status for ${item.title}`}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="not_started">Not Started</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={String(Math.round(item.percent_complete))}
                    onValueChange={(value) =>
                      handleUpdateProgress(item.id, item.status, parseFloat(value))
                    }
                  >
                    <SelectTrigger
                      data-testid={`percent-select-${idx}`}
                      aria-label={`Percent complete for ${item.title}`}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[0, 25, 50, 65, 75, 100].map((val) => (
                        <SelectItem key={val} value={String(val)}>
                          {val}%
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {item.due_date && (
                  <div className="flex items-center gap-2 border-t border-[#E1E5E2] pt-3 text-xs text-[#667477]">
                    <Calendar className="h-3.5 w-3.5 text-[#0D7377]" aria-hidden="true" />
                    <span>Due: {new Date(item.due_date).toLocaleDateString()}</span>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Edit Goal Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-xl text-[#021227]">
              Edit Custom Goal
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEditGoal} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-title">Goal Title</Label>
              <Input
                id="edit-title"
                value={editGoal.title}
                onChange={(e) => setEditGoal({ ...editGoal, title: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-description">Description</Label>
              <Textarea
                id="edit-description"
                value={editGoal.description}
                onChange={(e) => setEditGoal({ ...editGoal, description: e.target.value })}
                rows={3}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-start-date">Start Date</Label>
                <Input
                  id="edit-start-date"
                  type="date"
                  value={editGoal.start_date}
                  onChange={(e) => setEditGoal({ ...editGoal, start_date: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-due-date">Due Date</Label>
                <Input
                  id="edit-due-date"
                  type="date"
                  value={editGoal.due_date}
                  onChange={(e) => setEditGoal({ ...editGoal, due_date: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="bg-[#0D7377] text-white hover:bg-[#0A5C60]">
                Save Changes
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Unnati;
