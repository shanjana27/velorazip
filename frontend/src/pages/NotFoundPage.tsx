import { Link } from "react-router-dom";
import { EmptyState } from "@/components/ui/States";
import { Container } from "@/components/ui/Container";

export function NotFoundPage() {
  return (
    <Container className="not-found-page">
      <EmptyState
        title="We couldn't find that page"
        description="The address may have changed, or the page may not exist."
        action={<Link className="button button--primary" to="/">Return home</Link>}
      />
    </Container>
  );
}
