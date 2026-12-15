import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";

export function CareerRecommendationsPage() {
  return (
    <div>
      <PageHeader
        title="Career Recommendations"
        description="Explore suitable developer and data roles matched to your extracted skills."
        badge="Coming in Phase 8"
      />
      <Card>
        <EmptyState
          icon={<Compass className="h-5 w-5" />}
          title="No role recommendations yet"
          description="Role matching across tracks like Full Stack Developer, Backend Developer, Python Developer, and Data Analyst will unlock once resume skill extraction is connected."
          action={
            <Link to="/dashboard">
              <Button variant="outline" size="sm">
                Back to Dashboard
              </Button>
            </Link>
          }
        />
      </Card>
    </div>
  );
}
