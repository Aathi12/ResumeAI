import { ShieldCheck, User as UserIcon } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { Card, CardHeader } from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";

export function SettingsPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Inspect your authenticated account profile and session details."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card padding="md">
          <CardHeader
            title="Account Profile"
            description="Loaded directly from GET /api/auth/me."
          />
          <dl className="mt-5 divide-y divide-slate-100 text-sm">
            <div className="flex items-center justify-between py-3">
              <dt className="flex items-center gap-2 text-slate-500">
                <UserIcon className="h-4 w-4" />
                Full Name
              </dt>
              <dd className="font-medium text-slate-900">{user?.name ?? "—"}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-500">Email Address</dt>
              <dd className="font-medium text-slate-900">{user?.email ?? "—"}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-500">Member Since</dt>
              <dd className="font-medium text-slate-900">
                {user?.created_at
                  ? new Date(user.created_at).toLocaleDateString()
                  : "—"}
              </dd>
            </div>
          </dl>
        </Card>

        <Card padding="md">
          <CardHeader
            title="Session & Security"
            description="JWT authentication status for this browser tab."
          />
          <div className="mt-5 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-600">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <div>
              <p className="font-medium text-slate-900">Active Bearer JWT Session</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Your access token is stored in tab-scoped session storage and sent
                with an Authorization: Bearer header. Closing this tab clears the
                client session automatically.
              </p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
