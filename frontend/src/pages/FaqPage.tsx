import { Link } from "react-router-dom";
import { Container } from "@/components/ui/Container";
import { PageHeader } from "@/components/ui/PageHeader";

const questions = [
  {
    question: "How does Velora work?",
    answer: "Velora is organised around a six-step gifting journey: share requirements, review AI-assisted recommendations, design a hamper, consider personalisation, preview the selection and prepare a quotation. The requirements wizard and catalogue recommendation request are available; the remaining interactive creation steps are still in development.",
  },
  {
    question: "How do AI recommendations work?",
    answer: "A trained recommendation model ranks products from the current catalogue using brief details such as occasion, recipient type, budget and preferences. Results are suggestions for review, not guarantees of suitability, availability or supplier acceptance.",
  },
  {
    question: "How are budgets and prices handled?",
    answer: "The catalogue shows listed retail prices, and the backend pricing service calculates from catalogue prices and supplied packaging, customisation and tax inputs. Current catalogue price notes say corporate or bulk pricing should be confirmed before quoting; a displayed catalogue price is not a final corporate quote.",
  },
  {
    question: "Can I arrange bulk gifting?",
    answer: "The catalogue includes a bulk-availability field, but current product records mark this information as needing verification. Recipient counts can be part of a hamper brief; supplier capacity, bulk pricing, delivery and fulfilment terms are not confirmed by this website.",
  },
  {
    question: "Can products be customised?",
    answer: "Product records contain a custom-branding field, currently marked as needing verification. Please do not assume that a product can be customised, or that customisation costs or lead times are confirmed.",
  },
  {
    question: "Can I add a logo or personal message?",
    answer: "The hamper data supports a text gift-card message. A logo upload or artwork workflow is not available in the current public experience. Product-specific branding must be confirmed before it is offered.",
  },
  {
    question: "How do I get a quotation?",
    answer: "The backend can generate a quotation for a saved hamper. The public hamper-creation and quotation journey is not yet connected end to end. Catalogue price notes also require corporate or bulk pricing to be confirmed before treating a figure as final.",
  },
  {
    question: "Can I place an order or send an enquiry?",
    answer: "The backend order API requires a saved hamper in a confirmed or quoted state. Public checkout is not part of this stage. This site has no contact-submission endpoint yet, so the contact form will not send or store your message.",
  },
];

export function FaqPage() {
  return (
    <section className="public-page">
      <Container>
        <PageHeader
          eyebrow="A few helpful answers"
          title="Frequently asked questions"
          description="What Velora can help with today, and what still needs to be confirmed."
        />
        <div className="faq-list">
          {questions.map((item, index) => (
            <details className="faq-item" key={item.question}>
              <summary>
                <span className="faq-item__number">{String(index + 1).padStart(2, "0")}</span>
                <span>{item.question}</span>
                <span className="faq-item__icon" aria-hidden="true">+</span>
              </summary>
              <div className="faq-item__answer"><p>{item.answer}</p></div>
            </details>
          ))}
        </div>
        <div className="faq-contact">
          <div>
            <p className="eyebrow">Still have questions?</p>
            <h2>Read our supplier information or visit contact.</h2>
          </div>
          <div className="faq-contact__actions">
            <Link className="button button--secondary" to="/suppliers">Supplier information</Link>
            <Link className="button button--primary" to="/contact">Contact</Link>
          </div>
        </div>
      </Container>
    </section>
  );
}
