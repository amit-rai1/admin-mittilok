import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ErrorBanner, LoadingState, PageHeader } from "../../components/Layout";
import { api, statusClass, type PartnerNursery } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";

type FormState = {
  businessName: string;
  ownerName: string;
  description: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  gstin: string;
};

const empty: FormState = {
  businessName: "",
  ownerName: "",
  description: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
  gstin: "",
};

export function PartnerNurseryPage() {
  const { user } = useAuth();
  const [form, setForm] = useState<FormState>(empty);
  const [profile, setProfile] = useState<PartnerNursery | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const nursery = await api<PartnerNursery>("/partner/nursery");
        if (cancelled) return;
        setProfile(nursery);
        setForm({
          businessName: nursery.businessName,
          ownerName: nursery.ownerName,
          description: nursery.description ?? "",
          phone: nursery.phone,
          address: nursery.address,
          city: nursery.city,
          state: nursery.state,
          pincode: nursery.pincode,
          gstin: nursery.gstin ?? "",
        });
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Unable to load nursery");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const nursery = await api<PartnerNursery>("/partner/nursery", {
        method: "PUT",
        body: {
          ...form,
          gstin: form.gstin.trim() || null,
          description: form.description.trim() || null,
        },
      });
      setProfile(nursery);
      setMessage("Nursery profile saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save nursery");
    } finally {
      setSaving(false);
    }
  }

  const title = profile?.businessName || user?.partnerName || "My nursery";

  return (
    <>
      <PageHeader
        title="My nursery"
        subtitle="This profile and pincode decide which logged-in shoppers see your catalog."
        actions={
          <Link className="outline-button" to="/">
            Back to dashboard
          </Link>
        }
      />
      <ErrorBanner message={error} />
      {message && <div className="success">{message}</div>}
      {loading ? (
        <LoadingState />
      ) : (
        <form className="nursery-profile" onSubmit={(e) => void onSubmit(e)}>
          <section className="panel nursery-hero">
            <div>
              <p className="kicker">Partner workspace</p>
              <h2>{title}</h2>
              <p className="muted" style={{ margin: "6px 0 0" }}>
                {profile?.email}
              </p>
            </div>
            <div className="nursery-hero-meta">
              {profile && <span className={statusClass(profile.statusName)}>{profile.statusName}</span>}
              <div className="nursery-pin">
                <small>Serving PIN</small>
                <strong>{form.pincode || "—"}</strong>
                <span>
                  {form.city}
                  {form.state ? `, ${form.state}` : ""}
                </span>
              </div>
            </div>
          </section>

          <div className="dashboard-grid">
            <section className="panel form-section">
              <h3>Contact</h3>
              <div className="form-grid">
                <label className="span-2">
                  Nursery / business name
                  <input required value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} />
                </label>
                <label>
                  Owner name
                  <input required value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} />
                </label>
                <label>
                  Phone
                  <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </label>
                <label className="span-2">
                  GSTIN (optional)
                  <input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
                </label>
                <label className="span-2">
                  About the nursery
                  <textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </label>
              </div>
            </section>

            <section className="panel form-section">
              <h3>Location</h3>
              <p className="muted" style={{ marginTop: 0 }}>
                Exact 6-digit PIN must match a shopper’s saved address for them to see only your listings.
              </p>
              <div className="form-grid">
                <label className="span-2">
                  Address
                  <input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </label>
                <label>
                  City
                  <input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                </label>
                <label>
                  State
                  <input required value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
                </label>
                <label>
                  Pincode
                  <input required value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} maxLength={6} />
                </label>
              </div>
            </section>
          </div>

          <div className="form-actions">
            <button className="primary-button" disabled={saving} type="submit">
              {saving ? "Saving…" : "Save profile"}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
