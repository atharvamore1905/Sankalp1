import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import "@/App.css";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { AdminAuthProvider, useAdminAuth } from "./context/AdminAuthContext";
import { Toaster } from "@/components/ui/sonner";
import Home from "./pages/Home";
import Jigyasa from "./pages/Jigyasa";
import CollegeDetail from "./pages/CollegeDetail";
import SkillDetail from "./pages/SkillDetail";
import JobDetail from "./pages/JobDetail";
import Margadarshak from "./pages/Margadarshak";
import Samarthya from "./pages/Samarthya";
import Drishtikon from "./pages/Drishtikon";
import Sahyog from "./pages/Sahyog";
import Unnati from "./pages/Unnati";
import Signin from "./pages/Signin";
import Signup from "./pages/Signup";
import Dashboard from "./pages/Dashboard";
import Profile from "./pages/Profile";
import AdminLogin from "./pages/AdminLogin";
import AdminDashboard from "./pages/AdminDashboard";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import { AppShell } from "./components/ds/AppShell";

// Protected Route Component
const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-screen" role="status" aria-live="polite">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#E1E5E2] border-t-[#0D7377]" />
        <span>Loading workspace...</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/signin" replace />;
  }

  return children;
};

// Admin Protected Route Component
const AdminProtectedRoute = ({ children }) => {
  const { admin, loading } = useAdminAuth();

  if (loading) {
    return (
      <div className="loading-screen" role="status" aria-live="polite">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#E1E5E2] border-t-[#0D7377]" />
        <span>Verifying administrator session...</span>
      </div>
    );
  }

  if (!admin) {
    return <Navigate to="/admin-login" replace />;
  }

  return children;
};

const WORKSPACE_PREFIXES = [
  "/dashboard",
  "/margadarshak",
  "/samarthya",
  "/unnati",
  "/sahyog",
  "/profile",
];

function AppRoutes() {
  const { user } = useAuth();
  const location = useLocation();
  const path = location.pathname;

  const isAdminRoute = path.startsWith("/admin-dashboard");
  const isWorkspaceRoute =
    WORKSPACE_PREFIXES.some((prefix) => path.startsWith(prefix)) ||
    (Boolean(user) && (path.startsWith("/jigyasa") || path.startsWith("/drishtikon")));

  const routesContent = (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/jigyasa" element={<Jigyasa />} />
      <Route path="/jigyasa/college/:id" element={<CollegeDetail />} />
      <Route path="/jigyasa/skill/:id" element={<SkillDetail />} />
      <Route path="/jigyasa/job/:id" element={<JobDetail />} />
      <Route path="/drishtikon" element={<Drishtikon />} />
      <Route path="/signin" element={<Signin />} />
      <Route path="/signup" element={<Signup />} />

      {/* Admin Routes */}
      <Route path="/admin-login" element={<AdminLogin />} />
      <Route
        path="/admin-dashboard"
        element={
          <AdminProtectedRoute>
            <AdminDashboard />
          </AdminProtectedRoute>
        }
      />

      {/* Protected Routes */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/margadarshak"
        element={
          <ProtectedRoute>
            <Margadarshak />
          </ProtectedRoute>
        }
      />
      <Route
        path="/samarthya"
        element={
          <ProtectedRoute>
            <Samarthya />
          </ProtectedRoute>
        }
      />
      <Route
        path="/unnati"
        element={
          <ProtectedRoute>
            <Unnati />
          </ProtectedRoute>
        }
      />
      <Route
        path="/sahyog"
        element={
          <ProtectedRoute>
            <Sahyog />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <Profile />
          </ProtectedRoute>
        }
      />
    </Routes>
  );

  if (isAdminRoute) {
    return <div className="app-wrapper">{routesContent}</div>;
  }

  if (isWorkspaceRoute && user) {
    return <AppShell>{routesContent}</AppShell>;
  }

  return (
    <div className="app-wrapper">
      <a href="#public-main" className="skip-link">
        Skip to main content
      </a>
      <Navbar />
      <main id="public-main" tabIndex={-1} className="main-content outline-none">
        {routesContent}
      </main>
      <Footer />
    </div>
  );
}

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <AuthProvider>
          <AdminAuthProvider>
            <AppRoutes />
            <Toaster />
          </AdminAuthProvider>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
