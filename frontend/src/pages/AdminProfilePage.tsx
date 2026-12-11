import { useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { adminApi } from "@/services/adminApi";
import { useAuth } from "@/contexts/AuthContext";
import type { User } from "@/types";

type FormFields = Pick<User, "name" | "company_name" | "phone" | "company_address" | "delivery_address">;
function errorText(error: unknown) {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "The profile could not be updated.";
}

export function AdminProfilePage() {
  const { updateProfile } = useAuth();
  const [user, setUser] = useState<User | null>(null);
  const [form, setForm] = useState<FormFields>({
    name: "",
    company_name: "",
    phone: "",
    company_address: "",
    delivery_address: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    adminApi.profile().then((profile) => {
      if (!active) return;
      setUser(profile);
      setForm({
        name: profile.name,
        company_name: profile.company_name ?? "",
        phone: profile.phone ?? "",
        company_address: profile.company_address ?? "",
        delivery_address: profile.delivery_address ?? "",
      });
    }).catch((reason: unknown) => {
      if (active) setError(errorText(reason));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const saved = await updateProfile(form);
      setUser(saved);
      setNotice("Administrator profile saved.");
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-page">
      <PageHeader eyebrow="Account settings" title="Admin profile" description="Update your own contact details. Role, account permissions and email are not editable here." breadcrumbs={[{ label: "Admin", to: "/admin" }, { label: "Admin profile" }]} />
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {notice && <p className="admin-success" role="status">{notice}</p>}
      {loading ? <p className="admin-state" role="status">Loading administrator profile…</p> : user && (
        <form className="admin-panel admin-form-grid" onSubmit={(event) => void submit(event)}>
          <label>Full name<input required maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label>Email<input type="email" readOnly value={user.email} /></label>
          <label>Company name<input maxLength={160} value={form.company_name} onChange={(event) => setForm({ ...form, company_name: event.target.value })} /></label>
          <label>Phone<input maxLength={30} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
          <label className="admin-form-wide">Company address<textarea rows={3} maxLength={500} value={form.company_address} onChange={(event) => setForm({ ...form, company_address: event.target.value })} /></label>
          <label className="admin-form-wide">Delivery address<textarea rows={3} maxLength={500} value={form.delivery_address} onChange={(event) => setForm({ ...form, delivery_address: event.target.value })} /></label>
          <div className="admin-form-actions admin-form-wide"><Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save profile"}</Button></div>
        </form>
      )}
    </div>
  );
}
