import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { ToastContainer } from "./components/ui/Toast";
import { DashboardLayout } from "./layouts/DashboardLayout";
import { AnalysisHistoryPage } from "./pages/AnalysisHistoryPage";
import { CareerRecommendationsPage } from "./pages/CareerRecommendationsPage";
import { DashboardPage } from "./pages/DashboardPage";
import { JobDescriptionsPage } from "./pages/JobDescriptionsPage";
import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { MyResumesPage } from "./pages/MyResumesPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ResumeAnalyzerPage } from "./pages/ResumeAnalyzerPage";
import { ResumeGeneratorPage } from "./pages/ResumeGeneratorPage";
import { SettingsPage } from "./pages/SettingsPage";

export function AppRoutes() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/analyzer" element={<ResumeAnalyzerPage />} />
              <Route path="/generator" element={<ResumeGeneratorPage />} />
              <Route path="/resumes" element={<MyResumesPage />} />
              <Route path="/jobs" element={<JobDescriptionsPage />} />
              <Route path="/history" element={<AnalysisHistoryPage />} />
              <Route path="/recommendations" element={<CareerRecommendationsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        <ToastContainer />
      </AuthProvider>
    </ToastProvider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
