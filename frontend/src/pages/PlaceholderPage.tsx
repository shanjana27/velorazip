import { Link } from "react-router-dom";
import { EmptyState } from "@/components/ui/States";
import { PageHeader } from "@/components/ui/PageHeader";

export function PlaceholderPage({
  title,
  description,
  eyebrow = "Velora · Foundation",
  breadcrumbs,
}: {
  title: string;
  description: string;
  eyebrow?: string;
  breadcrumbs?: Array<{ label: string; to?: string }>;
}) {
  return (
    <section className="placeholder-page">
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={description}
        breadcrumbs={breadcrumbs}
      />
      <EmptyState
        title="This experience is coming in a later stage"
        description="The navigation and shared interface foundation is ready. This page's full experience will be designed in its dedicated stage."
        action={<Link className="button button--secondary" to="/">Back to Velora</Link>}
      />
    </section>
  );
}
