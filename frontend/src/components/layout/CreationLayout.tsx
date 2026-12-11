import { Outlet, useLocation } from "react-router-dom";
import { creationSteps, CreationProgress } from "@/components/navigation/CreationProgress";
import { Container } from "@/components/ui/Container";

export function CreationLayout() {
  const { pathname } = useLocation();
  const currentStep = Math.max(0, creationSteps.findIndex((step) => step.path === pathname));

  return (
    <Container className="creation-layout">
      <div className="creation-layout__intro">
        <p className="eyebrow">Your gifting journey</p>
        <p className="creation-layout__title">A thoughtful gift, made personal.</p>
      </div>
      <CreationProgress currentStep={currentStep} />
      <Outlet />
    </Container>
  );
}
