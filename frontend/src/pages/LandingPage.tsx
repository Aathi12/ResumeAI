import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Compass,
  FileSearch,
  FileText,
  Layers,
  Menu,
  Play,
  Sparkles,
  Target,
  Upload,
  X,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { Button } from "../components/ui/Button";
import { Modal } from "../components/ui/Modal";

const FEATURES = [
  {
    title: "Resume Analysis",
    description:
      "Extract text from PDF resumes and surface structured technical skills, soft skills, and experience keywords.",
    icon: FileText,
  },
  {
    title: "Job Description Matching",
    description:
      "Measure resume-to-job alignment using transparent weighted scoring across skill coverage, keywords, and TF-IDF similarity.",
    icon: Target,
  },
  {
    title: "Missing Skills Detection",
    description:
      "Pinpoint skills requested in the job description that are absent from your resume before you submit an application.",
    icon: Layers,
  },
  {
    title: "Career Recommendations",
    description:
      "Discover suitable software and data roles based on your extracted skill profile along with gaps to close.",
    icon: Compass,
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Upload Resume",
    description: "Upload your PDF resume securely into your private workspace.",
    icon: Upload,
  },
  {
    step: "02",
    title: "Add Job Description",
    description: "Paste or save the target job description, role title, and company.",
    icon: Briefcase,
  },
  {
    step: "03",
    title: "Analyze Resume",
    description:
      "Run transparent skill extraction, keyword coverage, and TF-IDF similarity scoring.",
    icon: Sparkles,
  },
  {
    step: "04",
    title: "Improve Your Resume",
    description:
      "Review matched skills, missing skills, and concrete improvement suggestions.",
    icon: CheckCircle2,
  },
];

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [demoModalOpen, setDemoModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-slate-900">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-2xs">
              <FileSearch className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight">ResumeAI</span>
          </Link>

          <nav className="hidden items-center gap-8 md:flex" aria-label="Primary navigation">
            <a
              href="#features"
              className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              How It Works
            </a>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {isAuthenticated ? (
              <Link to="/dashboard">
                <Button size="sm" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Go to Dashboard
                </Button>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  Login
                </Link>
                <Link to="/register">
                  <Button size="sm">Get Started</Button>
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen ? (
          <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                How It Works
              </a>
              <div className="my-1 border-t border-slate-100" />
              {isAuthenticated ? (
                <Link to="/dashboard" onClick={() => setMobileMenuOpen(false)}>
                  <Button fullWidth>Go to Dashboard</Button>
                </Link>
              ) : (
                <div className="flex flex-col gap-2">
                  <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="outline" fullWidth>
                      Login
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                    <Button fullWidth>Get Started</Button>
                  </Link>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-100 bg-gradient-to-b from-slate-50/80 to-white">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-24 lg:py-28">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50/70 px-3.5 py-1 text-xs font-medium text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" />
              AI Resume Analyzer &amp; Job Matcher
            </div>

            <h1 className="mt-6 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.1]">
              Your Resume. Your Next Opportunity.
            </h1>

            <p className="mt-6 text-base leading-relaxed text-slate-600 sm:text-lg">
              ResumeAI compares your resume against real job descriptions using
              structured skill extraction, keyword coverage, and TF-IDF similarity
              so you can identify missing skills, refine your positioning, and apply
              with clarity.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
              <Link to={isAuthenticated ? "/dashboard" : "/register"}>
                <Button size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Start Analyzing
                </Button>
              </Link>
              <Button
                variant="outline"
                size="lg"
                leftIcon={<Play className="h-4 w-4 text-indigo-600" />}
                onClick={() => setDemoModalOpen(true)}
              >
                View Demo
              </Button>
            </div>
          </div>

          {/* Clean architectural product preview card (not fake customer data) */}
          <div className="mx-auto mt-14 max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                  Scoring Methodology
                </p>
                <h2 className="mt-0.5 text-base font-semibold text-slate-900">
                  Transparent Resume-to-Job Alignment Breakdown
                </h2>
              </div>
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
                Similarity Indicator
              </span>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <p className="text-xs font-medium text-slate-500">Skill Coverage</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">50%</p>
                <p className="mt-1 text-xs text-slate-600">
                  Matched vs. missing skills across technical and soft skill categories.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <p className="text-xs font-medium text-slate-500">Keyword Relevance</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">30%</p>
                <p className="mt-1 text-xs text-slate-600">
                  Overlap between high-signal job requirements and resume terminology.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <p className="text-xs font-medium text-slate-500">TF-IDF Similarity</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-900">20%</p>
                <p className="mt-1 text-xs text-slate-600">
                  Cosine similarity computed on extracted resume text and role text.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="border-b border-slate-100 py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Features
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Built for focused, transparent resume optimization
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Every insight is derived directly from your uploaded resume and the job
              description you want to target.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 transition-shadow duration-150 hover:shadow-sm"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-slate-900">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="bg-slate-50/70 py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              How It Works
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Four clear steps from PDF upload to tailored improvements
            </h2>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="relative rounded-2xl border border-slate-200 bg-white p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold tracking-wider text-indigo-600">
                      STEP {item.step}
                    </span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="rounded-3xl border border-slate-200 bg-slate-900 px-6 py-14 text-center text-white sm:px-12">
            <h2 className="text-3xl font-bold tracking-tight">
              Ready to benchmark your resume against your target role?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Create your free account to organize resumes, save job descriptions,
              and track match improvements over time.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link to={isAuthenticated ? "/dashboard" : "/register"}>
                <Button size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  {isAuthenticated ? "Open Dashboard" : "Create Free Account"}
                </Button>
              </Link>
              {!isAuthenticated ? (
                <Link to="/login">
                  <Button
                    variant="outline"
                    size="lg"
                    className="border-slate-700 bg-slate-800 text-white hover:bg-slate-700 hover:text-white"
                  >
                    Sign In
                  </Button>
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-sm text-slate-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2 text-slate-900">
            <FileSearch className="h-4 w-4 text-indigo-600" />
            <span className="font-semibold">ResumeAI</span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-500">AI Resume Analyzer &amp; Job Matcher</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#features" className="hover:text-slate-900">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-slate-900">
              How It Works
            </a>
            <Link to="/login" className="hover:text-slate-900">
              Login
            </Link>
            <Link to="/register" className="hover:text-slate-900">
              Register
            </Link>
          </div>
          <p className="text-xs text-slate-400">
            &copy; {new Date().getFullYear()} ResumeAI
          </p>
        </div>
      </footer>

      {/* Interactive Demo Workflow Modal */}
      <Modal
        isOpen={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        title="ResumeAI Analysis Workflow Preview"
        description="See how ResumeAI evaluates resume alignment without opaque black-box scoring."
        footer={
          <>
            <Button variant="outline" onClick={() => setDemoModalOpen(false)}>
              Close
            </Button>
            <Link to={isAuthenticated ? "/dashboard" : "/register"}>
              <Button onClick={() => setDemoModalOpen(false)}>
                {isAuthenticated ? "Go to Dashboard" : "Get Started"}
              </Button>
            </Link>
          </>
        }
      >
        <div className="space-y-4 text-sm text-slate-600">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="font-semibold text-slate-900">1. PDF Text Extraction</p>
            <p className="mt-1 text-xs text-slate-600">
              Uploaded PDFs (up to 5 MB) are validated and parsed with PyMuPDF so you
              can inspect the extracted plain text before running an analysis.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="font-semibold text-slate-900">2. Weighted Match Scoring</p>
            <p className="mt-1 text-xs text-slate-600">
              Match scores combine skill coverage (50%), keyword relevance (30%), and
              TF-IDF cosine similarity (20%) as a transparent similarity indicator.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="font-semibold text-slate-900">3. Actionable Suggestions</p>
            <p className="mt-1 text-xs text-slate-600">
              Review matched skills, missing skills, role recommendations, and past
              analyses in your private dashboard.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
