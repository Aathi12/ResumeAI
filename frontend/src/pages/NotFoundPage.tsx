import { Link } from "react-router-dom";
import { ArrowLeft, FileSearch } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { Button } from "../components/ui/Button";

export function NotFoundPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
        <FileSearch className="h-6 w-6" />
      </div>
      <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-indigo-600">
        404 Error
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
        Page not found
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        The page you requested does not exist or may have been moved.
      </p>
      <div className="mt-6">
        <Link to={isAuthenticated ? "/dashboard" : "/"}>
          <Button leftIcon={<ArrowLeft className="h-4 w-4" />}>
            {isAuthenticated ? "Return to Dashboard" : "Return to Home"}
          </Button>
        </Link>
      </div>
    </div>
  );
}
