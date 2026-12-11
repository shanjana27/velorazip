import { useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { useAuth } from "@/contexts/AuthContext";

interface ProfileForm {
  name: string;
  company_name: string;
  phone: string;
  company_address: string;
  delivery_address: string;
}

function messageFrom(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "Your profile could not be updated.";
}

export function CustomerProfilePage() {
  const { user, updateProfile } = useAuth();
  const [form, setForm] = useState<ProfileForm>({
    name: "",
    company_name: "",
    phone: "",
    company_address: "",
    delivery_address: "",
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    setForm({
      name: user.name,
      company_name: user.company_name ?? "",
      phone: user.phone ?? "",
      company_address: user.company_address ?? "",
      delivery_address: user.delivery_address ?? "",
    });
  }, [user]);

  const updateField = (field: keyof ProfileForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setMessage("");
    setError("");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      await updateProfile(form);
      setMessage("Your profile has been updated.");
    } catch (reason) {
      setError(messageFrom(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="customer-profile-page">
      <PageHeader
        eyebrow="Your account"
        title="My Profile"
        description="Keep your contact and company details ready for future gifting enquiries."
        breadcrumbs={[{ label: "Dashboard", to: "/dashboard" }, { label: "My Profile" }]}
      />
      <form className="customer-profile-form" onSubmit={(event) => void submit(event)}>
        <div className="customer-profile-form__intro">
          <p>Registered account details</p>
          <span>Your email is used for sign-in and cannot be changed here.</span>
        </div>
        <label>
          Full name
          <input
            autoComplete="name"
            maxLength={120}
            required
            value={form.name}
            onChange={(event) => updateField("name", event.target.value)}
          />
        </label>
        <label>
          Email address
          <input type="email" autoComplete="email" value={user?.email ?? ""} readOnly />
        </label>
        <label>
          Company name
          <input
            autoComplete="organization"
            maxLength={160}
            value={form.company_name}
            onChange={(event) => updateField("company_name", event.target.value)}
          />
        </label>
        <label>
          Phone number
          <input
            type="tel"
            autoComplete="tel"
            maxLength={30}
            value={form.phone}
            onChange={(event) => updateField("phone", event.target.value)}
          />
        </label>
        <label className="customer-profile-form__wide">
          Company address
          <textarea
            autoComplete="street-address"
            maxLength={500}
            rows={3}
            value={form.company_address}
            onChange={(event) => updateField("company_address", event.target.value)}
          />
        </label>
        <label className="customer-profile-form__wide">
          Delivery address
          <textarea
            autoComplete="shipping street-address"
            maxLength={500}
            rows={3}
            value={form.delivery_address}
            onChange={(event) => updateField("delivery_address", event.target.value)}
          />
        </label>
        {error && <p className="customer-form-message customer-form-message--error" role="alert">{error}</p>}
        {message && <p className="customer-form-message customer-form-message--success" role="status">{message}</p>}
        <div className="customer-profile-form__actions">
          <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save profile"}</Button>
        </div>
      </form>
    </div>
  );
}
