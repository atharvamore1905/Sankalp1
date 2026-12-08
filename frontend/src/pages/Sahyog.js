import { useState, useEffect, useMemo } from "react";
import axios from "axios";
import {
  Users,
  Plus,
  MessageCircle,
  BookOpen,
  FileText,
  UserPlus,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";
import { API } from "../lib/api";
import { formatApiError } from "../lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PageHeader,
  StatusBadge,
  GuestBanner,
  LoadingState,
  EmptyState,
} from "@/components/ds";
import { cn } from "@/lib/utils";

const Sahyog = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("community");
  const [postFilter, setPostFilter] = useState("all");
  const [posts, setPosts] = useState([]);
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [mentorDialogOpen, setMentorDialogOpen] = useState(false);

  const [newPost, setNewPost] = useState({
    title: "",
    content: "",
    type: "question",
    author: user?.name || "Student",
  });

  const [mentorRequest, setMentorRequest] = useState({
    name: user?.name || "",
    email: user?.is_guest ? "guest@sankalp.ai" : user?.email || "",
    domain: "Data Science & AI",
    message: "",
  });

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  useEffect(() => {
    if (user?.name) {
      setNewPost((prev) => ({ ...prev, author: user.name }));
      setMentorRequest((prev) => ({
        ...prev,
        name: user.name,
        email: user.is_guest ? "guest@sankalp.ai" : user.email || prev.email,
      }));
    }
  }, [user]);

  const fetchData = async () => {
    setLoading(true);
    try {
      if (activeTab === "community") {
        const res = await axios.get(`${API}/sahyog/posts`);
        setPosts(res.data.posts || []);
      } else if (activeTab === "resources") {
        const res = await axios.get(`${API}/sahyog/resources`);
        setResources(res.data.resources || []);
      }
    } catch (error) {
      toast.error(formatApiError(error, "Unable to load community data."));
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePost = async (e) => {
    e?.preventDefault();
    if (!newPost.title.trim() || !newPost.content.trim() || !newPost.author.trim()) {
      toast.error("Please fill in your name, title, and post content.");
      return;
    }

    try {
      const res = await axios.post(`${API}/sahyog/posts`, newPost, {
        withCredentials: true,
      });
      setNewPost({
        title: "",
        content: "",
        type: "question",
        author: user?.name || "Student",
      });
      setDialogOpen(false);
      if (res.data?.is_demo) {
        toast.info("Demo Mode: Community post simulated successfully in sandbox!");
      } else {
        toast.success("Post created successfully!");
        fetchData();
      }
    } catch (error) {
      toast.error(formatApiError(error, "Failed to create post."));
    }
  };

  const handleMentorRequest = async (e) => {
    e?.preventDefault();
    if (!mentorRequest.name.trim() || !mentorRequest.email.trim() || !mentorRequest.domain.trim()) {
      toast.error("Please complete name, email, and domain of interest.");
      return;
    }

    try {
      const res = await axios.post(`${API}/sahyog/mentor-request`, mentorRequest, {
        withCredentials: true,
      });
      setMentorRequest({
        name: user?.name || "",
        email: user?.is_guest ? "guest@sankalp.ai" : user?.email || "",
        domain: "Data Science & AI",
        message: "",
      });
      setMentorDialogOpen(false);
      if (res.data?.is_demo) {
        toast.info("Demo Mode: Mentor request simulated successfully in sandbox!");
      } else {
        toast.success("Mentor request submitted successfully!");
      }
    } catch (error) {
      toast.error(formatApiError(error, "Failed to submit mentor request."));
    }
  };

  const getPostIcon = (type) => {
    switch (type) {
      case "guide":
        return BookOpen;
      case "resource":
        return FileText;
      default:
        return MessageCircle;
    }
  };

  const filteredPosts = useMemo(() => {
    if (postFilter === "all") return posts;
    return posts.filter((p) => p.type === postFilter);
  }, [posts, postFilter]);

  return (
    <div className="space-y-6" data-testid="sahyog-page">
      <PageHeader
        eyebrow="Sahyog • Collaboration & Mentorship"
        title="SAHYOG"
        subtitle="Share peer questions, publish learning guides, browse curated resources, and request domain mentorship."
        icon={Users}
        actions={
          <>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button
                  className="bg-[#0D7377] font-semibold text-white hover:bg-[#0A5C60]"
                  data-testid="btn-new-post"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Create Post</span>
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle className="font-display text-xl text-[#021227]">
                    Create Community Post
                  </DialogTitle>
                </DialogHeader>
                <form onSubmit={handleCreatePost} className="space-y-4 pt-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="author">Your Name</Label>
                    <Input
                      id="author"
                      value={newPost.author}
                      onChange={(e) => setNewPost({ ...newPost, author: e.target.value })}
                      required
                      data-testid="input-author"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="post-type">Post Type</Label>
                    <Select
                      value={newPost.type}
                      onValueChange={(value) => setNewPost({ ...newPost, type: value })}
                    >
                      <SelectTrigger id="post-type" data-testid="select-post-type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="question">Question</SelectItem>
                        <SelectItem value="guide">Guide</SelectItem>
                        <SelectItem value="resource">Resource</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="title">Title</Label>
                    <Input
                      id="title"
                      value={newPost.title}
                      onChange={(e) => setNewPost({ ...newPost, title: e.target.value })}
                      required
                      data-testid="input-post-title"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="content">Content</Label>
                    <Textarea
                      id="content"
                      value={newPost.content}
                      onChange={(e) => setNewPost({ ...newPost, content: e.target.value })}
                      rows={5}
                      required
                      data-testid="input-post-content"
                    />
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
                      data-testid="btn-submit-post"
                    >
                      Submit Post
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={mentorDialogOpen} onOpenChange={setMentorDialogOpen}>
              <DialogTrigger asChild>
                <Button
                  variant="outline"
                  className="border-[#021227] bg-white text-[#021227] hover:border-[#0D7377] hover:bg-[#DCE9E6]/50 hover:text-[#0D7377]"
                  data-testid="btn-request-mentor"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Request Mentor</span>
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle className="font-display text-xl text-[#021227]">
                    Request a Mentor
                  </DialogTitle>
                </DialogHeader>
                <form onSubmit={handleMentorRequest} className="space-y-4 pt-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="mentor-name">Your Name</Label>
                    <Input
                      id="mentor-name"
                      value={mentorRequest.name}
                      onChange={(e) =>
                        setMentorRequest({ ...mentorRequest, name: e.target.value })
                      }
                      required
                      data-testid="input-mentor-name"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mentor-email">Email</Label>
                    <Input
                      id="mentor-email"
                      type="email"
                      value={mentorRequest.email}
                      onChange={(e) =>
                        setMentorRequest({ ...mentorRequest, email: e.target.value })
                      }
                      required
                      data-testid="input-mentor-email"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mentor-domain">Domain of Interest</Label>
                    <Input
                      id="mentor-domain"
                      value={mentorRequest.domain}
                      onChange={(e) =>
                        setMentorRequest({ ...mentorRequest, domain: e.target.value })
                      }
                      required
                      data-testid="input-mentor-domain"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mentor-message">Message</Label>
                    <Textarea
                      id="mentor-message"
                      value={mentorRequest.message}
                      onChange={(e) =>
                        setMentorRequest({ ...mentorRequest, message: e.target.value })
                      }
                      rows={4}
                      data-testid="input-mentor-message"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setMentorDialogOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      className="bg-[#0D7377] text-white hover:bg-[#0A5C60]"
                      data-testid="btn-submit-mentor"
                    >
                      Submit Request
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </>
        }
      />

      {user?.is_guest && (
        <GuestBanner
          testId="sahyog-demo-banner"
          title="Guest Mode Community Sandbox"
          description="Create discussion posts and submit mentor requests; guest actions are safely simulated so production community boards stay clean."
        />
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <TabsList
            className="grid h-auto w-full grid-cols-2 gap-1.5 rounded-xl border border-[#E1E5E2] bg-white p-1.5 sm:inline-flex sm:w-auto"
            data-testid="sahyog-tabs"
          >
            <TabsTrigger
              value="community"
              data-testid="tab-community"
              className="gap-2 rounded-lg px-4 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Community Posts</span>
            </TabsTrigger>
            <TabsTrigger
              value="resources"
              data-testid="tab-resources"
              className="gap-2 rounded-lg px-4 py-2 text-xs font-semibold data-[state=active]:bg-[#0D7377] data-[state=active]:text-white sm:text-sm"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Resources</span>
            </TabsTrigger>
          </TabsList>

          {activeTab === "community" && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter post type">
              {["all", "question", "guide", "resource"].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setPostFilter(f)}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors",
                    postFilter === f
                      ? "border-[#0D7377] bg-[#0D7377] text-white"
                      : "border-[#E1E5E2] bg-white text-[#021227] hover:border-[#B7D3CE] hover:bg-[#DCE9E6]/60 hover:text-[#0D7377]"
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          )}
        </div>

        <TabsContent value="community" data-testid="community-content" className="mt-5">
          {loading ? (
            <LoadingState cards={3} columns={1} label="Loading community posts" />
          ) : filteredPosts.length === 0 ? (
            <EmptyState
              icon={MessageCircle}
              title="No community posts yet"
              description="Start a conversation by asking a question or sharing a career guide."
            />
          ) : (
            <div className="space-y-4">
              {filteredPosts.map((post, idx) => {
                const Icon = getPostIcon(post.type);
                const badgeVariant =
                  post.type === "guide"
                    ? "teal"
                    : post.type === "resource"
                    ? "navy"
                    : "neutral";
                return (
                  <article
                    key={post.id || idx}
                    data-testid={`post-card-${idx}`}
                    className="surface-card p-6 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge variant={badgeVariant} icon={Icon}>
                        <span className="capitalize">{post.type}</span>
                      </StatusBadge>
                      <span className="text-xs text-[#667477]">
                        by <strong className="text-[#021227]">{post.author}</strong> •{" "}
                        {new Date(post.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <h2 className="font-display text-xl font-bold text-[#021227]">
                      {post.title}
                    </h2>
                    <p className="text-sm leading-relaxed text-[#667477]">{post.content}</p>
                  </article>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="resources" data-testid="resources-content" className="mt-5">
          {loading ? (
            <LoadingState cards={4} columns={3} label="Loading resources" />
          ) : resources.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No curated resources available"
              description="Check back soon for guides and community playbooks."
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {resources.map((resource, idx) => (
                <article
                  key={idx}
                  data-testid={`resource-card-${idx}`}
                  className="surface-card flex flex-col justify-between p-6"
                >
                  <div>
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#DCE9E6] text-[#0D7377]">
                      {resource.type === "guide" ? (
                        <BookOpen className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <FileText className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>
                    <h3 className="mt-4 font-display text-lg font-bold text-[#021227]">
                      {resource.title}
                    </h3>
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#E1E5E2]">
                    <StatusBadge variant="teal">
                      <span className="uppercase">{resource.type}</span>
                    </StatusBadge>
                  </div>
                </article>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Sahyog;
