import { Link } from "react-router-dom";

export const creationSteps = [
  { label: "Requirements", path: "/create/requirements" },
  { label: "Recommendations", path: "/create/recommendations" },
  { label: "Hamper Designer", path: "/create/designer" },
  { label: "Personalisation", path: "/create/personalisation" },
  { label: "Final Preview", path: "/create/preview" },
  { label: "Quotation", path: "/create/quotation" },
  { label: "Enquiry", path: "/create/enquiry" },
];

export function CreationProgress({
  currentStep,
  onStepSelect,
}: {
  currentStep: number;
  onStepSelect?: (step: number) => void;
}) {
  return (
    <nav className="creation-progress" aria-label="Hamper creation progress">
      <ol>
        {creationSteps.map((step, index) => {
          const state = index < currentStep ? "completed" : index === currentStep ? "active" : "upcoming";
          return (
            <li className={`creation-step creation-step--${state}`} key={step.path}>
              {state === "completed" ? (
                onStepSelect ? (
                  <button type="button" onClick={() => onStepSelect(index)}>
                    <span className="creation-step__number" aria-hidden="true">✓</span>
                    <span className="creation-step__label">{step.label}</span>
                  </button>
                ) : (
                  <Link to={step.path}>
                    <span className="creation-step__number" aria-hidden="true">✓</span>
                    <span className="creation-step__label">{step.label}</span>
                  </Link>
                )
              ) : (
                <span
                  className="creation-step__content"
                  aria-current={state === "active" ? "step" : undefined}
                  aria-disabled={state === "upcoming" ? true : undefined}
                >
                  <span className="creation-step__number" aria-hidden="true">{index + 1}</span>
                  <span className="creation-step__label">{step.label}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
