import { useState, type FormEvent } from "react";
import { Container } from "@/components/ui/Container";
import { PageHeader } from "@/components/ui/PageHeader";
import { TextInput } from "@/components/ui/FormField";

export function ContactPage() {
  const [message, setMessage] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage(
      "No message was sent. Contact submissions are not connected to a backend endpoint yet; please do not include sensitive information in this form."
    );
  };

  return (
    <section className="public-page">
      <Container>
        <PageHeader
          eyebrow="Contact Velora"
          title="We'd like to hear what you're planning"
          description="Share a gifting question or supplier enquiry. Contact details are not published because none are currently configured."
        />
        <div className="contact-layout">
          <div className="contact-aside">
            <p className="eyebrow">A note before you write</p>
            <h2>This form is not connected yet.</h2>
            <p>
              You can check the required fields and draft a message, but the site does not
              currently provide a contact-submission service. Your information will not be
              sent or saved.
            </p>
            <div className="contact-aside__detail">
              <span aria-hidden="true">01</span>
              <p>There is no verified public email address or phone number configured.</p>
            </div>
            <div className="contact-aside__detail">
              <span aria-hidden="true">02</span>
              <p>Do not enter payment information or other sensitive personal details.</p>
            </div>
          </div>
          <form className="contact-form" onSubmit={handleSubmit}>
            <TextInput
              id="contact-name"
              name="name"
              label="Name"
              autoComplete="name"
              maxLength={120}
              required
            />
            <TextInput
              id="contact-email"
              name="email"
              label="Email"
              type="email"
              autoComplete="email"
              maxLength={254}
              required
            />
            <TextInput
              id="contact-subject"
              name="subject"
              label="Subject"
              maxLength={160}
              required
            />
            <div className="form-field">
              <label className="form-label" htmlFor="contact-message">Message</label>
              <textarea
                className="form-control contact-form__message"
                id="contact-message"
                name="message"
                rows={6}
                maxLength={2000}
                required
              />
              <span className="form-hint">Up to 2,000 characters. Nothing is transmitted by this form.</span>
            </div>
            <button className="button button--primary" type="submit">Check and continue</button>
            {message && <p className="contact-form__notice" role="alert">{message}</p>}
          </form>
        </div>
      </Container>
    </section>
  );
}
