import uuid
import copy
import logging
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Optional

logger = logging.getLogger("sankalp.demo")

def utc_now() -> datetime:
    return datetime.now(timezone.utc)

def _parse_iso_dt(value: Any) -> Optional[datetime]:
    if not value:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str):
        try:
            dt = datetime.fromisoformat(value)
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            return None
    return None

# Sample candidate profile for demo mode
SAMPLE_DEMO_PROFILE = {
    "name": "Guest User",
    "headline": "Pre-final Year B.Tech Student & Aspiring Data Specialist",
    "email": "guest@sankalp.ai",
    "phone_no": "+91 98765 43210",
    "location": "Pune, Maharashtra",
    "education": {
        "degree": "B.Tech in Computer Engineering",
        "institution": "Pune Institute of Computer Technology",
        "graduation_year": 2027,
        "gpa": 8.2,
        "marks_12th": 84.0,
        "marks_10th": 88.0,
        "backlogs": 0
    },
    "skills": ["Python", "SQL", "Excel", "Data Visualization", "JavaScript", "React"],
    "certifications": [
        {
            "title": "Google Data Analytics Professional Certificate",
            "issuer": "Coursera / Google",
            "year": 2025
        },
        {
            "title": "Full-Stack Web Development Foundation",
            "issuer": "Sankalp Learning Path",
            "year": 2025
        }
    ],
    "projects": [
        {
            "title": "Student Career Placement Predictor",
            "tech_stack": ["Python", "Scikit-Learn", "FastAPI"],
            "description": "Built a predictive model scoring candidate readiness against entry-level tech requirements."
        },
        {
            "title": "Sankalp Community Collaboration Portal",
            "tech_stack": ["React", "Node.js", "MongoDB"],
            "description": "Developed a collaborative peer study group and mentor matching module."
        }
    ],
    "target_domain": "Data Science / Analytics",
    "preferred_roles": ["Data Analyst", "Data Scientist", "Full-Stack Web Developer"],
    "is_demo_profile": True
}

# Initial sample goals and milestones for the Unnati progress tracker
SAMPLE_DEMO_GOALS = [
    {
        "id": "demo-item-1",
        "title": "Stage 1: SQL & Database Query Optimization",
        "type": "skill",
        "status": "completed",
        "percent_complete": 100.0,
        "start_date": (utc_now() - timedelta(days=30)).isoformat(),
        "due_date": (utc_now() - timedelta(days=5)).isoformat(),
        "description": "Master complex joins, indexing, and window functions.",
        "metadata_json": {"level": "Foundation", "is_demo": True}
    },
    {
        "id": "demo-item-2",
        "title": "Stage 2: Python Data Science Bootcamp (Pandas & NumPy)",
        "type": "course",
        "status": "in_progress",
        "percent_complete": 65.0,
        "start_date": (utc_now() - timedelta(days=14)).isoformat(),
        "due_date": (utc_now() + timedelta(days=14)).isoformat(),
        "description": "Complete interactive exercises and statistical modeling assignments.",
        "metadata_json": {"level": "Learning", "is_demo": True}
    },
    {
        "id": "demo-item-3",
        "title": "Stage 3: End-to-End Analytics Portfolio Dashboard",
        "type": "project",
        "status": "not_started",
        "percent_complete": 0.0,
        "start_date": (utc_now() + timedelta(days=15)).isoformat(),
        "due_date": (utc_now() + timedelta(days=45)).isoformat(),
        "description": "Deploy public dashboard on Vercel with live MongoDB connection.",
        "metadata_json": {"level": "Projects", "is_demo": True}
    },
    {
        "id": "demo-item-4",
        "title": "Stage 4: Technical Mock Interviews & Resume Review",
        "type": "custom_goal",
        "status": "not_started",
        "percent_complete": 0.0,
        "start_date": (utc_now() + timedelta(days=46)).isoformat(),
        "due_date": (utc_now() + timedelta(days=60)).isoformat(),
        "description": "Schedule 2 peer mock interviews through Sahyog and refine LinkedIn.",
        "metadata_json": {"level": "Job Preparation", "is_demo": True}
    }
]

# In-memory isolation fallback for demo sessions (also synced with MongoDB demo_sessions collection)
_demo_sessions_memory: Dict[str, Dict[str, Any]] = {}
_expired_sessions_memory: set = set()


class DemoSessionManager:
    @staticmethod
    def create_session(session_id: Optional[str] = None) -> Dict[str, Any]:
        """Initialize an isolated guest demo session with realistic sample data."""
        sid = session_id or f"guest_{uuid.uuid4().hex[:12]}"
        now = utc_now()
        session_data = {
            "session_id": sid,
            "user_id": sid,
            "name": "Guest User",
            "email": f"guest.{sid[:8]}@sankalp.ai",
            "phone_no": "+91 98765 43210",
            "role": "guest",
            "is_guest": True,
            "profile": copy.deepcopy(SAMPLE_DEMO_PROFILE),
            "progress_items": copy.deepcopy(SAMPLE_DEMO_GOALS),
            "chat_count": 0,
            "max_chat_limit": 5,
            "created_at": now.isoformat(),
            "expires_at": (now + timedelta(hours=12)).isoformat(),
            "last_active_at": now.isoformat()
        }
        _expired_sessions_memory.discard(sid)
        _demo_sessions_memory[sid] = session_data
        return session_data

    @staticmethod
    def _is_expired(session_data: Dict[str, Any]) -> bool:
        expires_at = _parse_iso_dt(session_data.get("expires_at"))
        if expires_at is None:
            return True
        return utc_now() > expires_at

    @staticmethod
    async def get_session(session_id: str, db: Any = None) -> Optional[Dict[str, Any]]:
        """
        Retrieve active guest session from memory or MongoDB demo_sessions.
        Strictly prevents expired persisted or in-memory sessions from being revived.
        """
        if not session_id or not session_id.startswith("guest_"):
            return None

        if session_id in _expired_sessions_memory:
            return None

        # Check in-memory store
        session = _demo_sessions_memory.get(session_id)
        if session:
            if DemoSessionManager._is_expired(session):
                _demo_sessions_memory.pop(session_id, None)
                _expired_sessions_memory.add(session_id)
                return None
            return session

        # Check MongoDB demo_sessions collection
        if db is not None:
            try:
                doc = await db.demo_sessions.find_one({"session_id": session_id}, {"_id": 0})
                if doc:
                    if DemoSessionManager._is_expired(doc):
                        _expired_sessions_memory.add(session_id)
                        return None
                    _demo_sessions_memory[session_id] = doc
                    return doc
            except Exception as e:
                logger.warning(f"Error fetching demo session from DB: {type(e).__name__}")

        # Only lazily initialize if the session has never existed (e.g. cold serverless instance
        # when DB is unavailable); never revive a session that was recorded as expired.
        recreated = DemoSessionManager.create_session(session_id=session_id)
        return recreated

    @staticmethod
    async def save_session(session_data: Dict[str, Any], db: Any = None) -> None:
        """Persist demo session state isolated from real production users."""
        sid = session_data.get("session_id")
        if not sid:
            return
        session_data["last_active_at"] = utc_now().isoformat()
        _demo_sessions_memory[sid] = session_data

        if db is not None:
            try:
                await db.demo_sessions.update_one(
                    {"session_id": sid},
                    {"$set": session_data},
                    upsert=True
                )
            except Exception as e:
                logger.warning(f"Error persisting demo session to MongoDB: {type(e).__name__}")

    @staticmethod
    async def get_progress(session_id: str, db: Any = None) -> Optional[Dict[str, Any]]:
        """Fetch demo progress items and live computed metrics for guest."""
        session = await DemoSessionManager.get_session(session_id, db)
        if not session:
            return None
        items = session.get("progress_items", [])

        total_items = len(items)
        completed = len([i for i in items if i.get("status") == "completed"])
        in_progress = len([i for i in items if i.get("status") == "in_progress"])
        not_started = len([i for i in items if i.get("status") == "not_started"])

        now = utc_now()
        upcoming = []
        for item in items:
            if item.get("due_date") and item.get("status") != "completed":
                due = _parse_iso_dt(item.get("due_date"))
                if due and due > now:
                    upcoming.append(item)

        upcoming.sort(key=lambda x: str(x.get("due_date", "")))

        return {
            "items": items,
            "stats": {
                "total": total_items,
                "completed": completed,
                "in_progress": in_progress,
                "not_started": not_started,
                "completion_rate": round((completed / total_items * 100) if total_items > 0 else 0, 1)
            },
            "upcoming_deadlines": upcoming[:5],
            "is_demo_mode": True
        }

    @staticmethod
    async def add_goal(session_id: str, goal_data: Dict[str, Any], db: Any = None) -> Optional[Dict[str, Any]]:
        session = await DemoSessionManager.get_session(session_id, db)
        if not session:
            return None

        item_id = f"demo-goal-{uuid.uuid4().hex[:8]}"
        start_dt = goal_data.get("start_date")
        due_dt = goal_data.get("due_date")
        new_item = {
            "id": item_id,
            "user_id": session_id,
            "title": goal_data.get("title", "Custom Goal"),
            "type": "custom_goal",
            "status": "not_started",
            "percent_complete": 0.0,
            "start_date": start_dt.isoformat() if isinstance(start_dt, datetime) else start_dt,
            "due_date": due_dt.isoformat() if isinstance(due_dt, datetime) else due_dt,
            "description": goal_data.get("description", ""),
            "metadata_json": {"custom": True, "is_demo": True},
            "created_at": utc_now().isoformat(),
            "updated_at": utc_now().isoformat()
        }
        session["progress_items"].append(new_item)
        await DemoSessionManager.save_session(session, db)
        return {"message": "Demo goal created successfully (temporary demo session)", "goal_id": item_id, "is_demo": True}

    @staticmethod
    async def update_progress(session_id: str, item_id: str, status: Optional[str], percent: Optional[float], db: Any = None) -> bool:
        session = await DemoSessionManager.get_session(session_id, db)
        if not session:
            return False

        updated = False
        for item in session.get("progress_items", []):
            if item.get("id") == item_id:
                if status:
                    item["status"] = status
                if percent is not None:
                    item["percent_complete"] = percent
                    if percent == 100:
                        item["status"] = "completed"
                    elif percent > 0:
                        item["status"] = "in_progress"
                item["updated_at"] = utc_now().isoformat()
                updated = True
                break

        if updated:
            await DemoSessionManager.save_session(session, db)
        return updated

    @staticmethod
    async def delete_goal(session_id: str, goal_id: str, db: Any = None) -> bool:
        session = await DemoSessionManager.get_session(session_id, db)
        if not session:
            return False

        initial_len = len(session.get("progress_items", []))
        session["progress_items"] = [i for i in session.get("progress_items", []) if i.get("id") != goal_id]
        if len(session["progress_items"]) < initial_len:
            await DemoSessionManager.save_session(session, db)
            return True
        return False

    @staticmethod
    async def import_roadmap(session_id: str, roadmap: Dict[str, Any], db: Any = None) -> Optional[int]:
        session = await DemoSessionManager.get_session(session_id, db)
        if not session:
            return None

        count = 0
        career = str(roadmap.get("career", "Target Career"))[:120]
        for level in roadmap.get("levels", [])[:10]:
            level_name = str(level.get("level", level.get("stage_name", "Milestone")))[:100]
            for skill in level.get("skills", [])[:25]:
                session["progress_items"].append({
                    "id": f"demo-skill-{uuid.uuid4().hex[:8]}",
                    "user_id": session_id,
                    "title": f"{level_name}: {str(skill)[:100]}",
                    "type": "skill",
                    "status": "not_started",
                    "percent_complete": 0.0,
                    "description": f"Learn {str(skill)[:100]} for {career}",
                    "metadata_json": {"level": level_name, "is_demo": True},
                    "created_at": utc_now().isoformat()
                })
                count += 1
            for course in level.get("courses", [])[:25]:
                session["progress_items"].append({
                    "id": f"demo-course-{uuid.uuid4().hex[:8]}",
                    "user_id": session_id,
                    "title": str(course)[:150],
                    "type": "course",
                    "status": "not_started",
                    "percent_complete": 0.0,
                    "description": f"Complete course for {career}",
                    "metadata_json": {"level": level_name, "is_demo": True},
                    "created_at": utc_now().isoformat()
                })
                count += 1
        await DemoSessionManager.save_session(session, db)
        return count
