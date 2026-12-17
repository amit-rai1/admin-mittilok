import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState, ErrorBanner, ListToolbar, LoadingState, PageHeader } from "../../components/Layout";
import { api, formatDate, getErrorMessage, type PartnerNursery } from "../../lib/api";
import { toast } from "../../lib/toast";

const STATUS_FILTERS = [
  "Pending",
  "Draft",
  "Submitted",
  "UnderReview",
  "ActionRequired",
  "Approved",
  "Rejected",
  "Suspended",
] as const;

function statusOf(row: PartnerNursery) {
  return (row.statusName || String(row.status)).trim();
}

export function PartnersPage() {
  const [items, setItems] = useState<PartnerNursery[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [status, setStatus] = useState("");
  const [appliedStatus, setAppliedStatus] = useState("");
  const [store, setStore] = useState("");
  const [appliedStore, setAppliedStore] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setItems(await api<PartnerNursery[]>("/admin/partners"));
    } catch (caught) {
      setError(getErrorMessage(caught, "Unable to load partners"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const q = appliedQuery.trim().toLowerCase();
    return items.filter((row) => {
      if (appliedStatus && statusOf(row).toLowerCase() !== appliedStatus.toLowerCase()) return false;
      if (appliedStore === "visible" && row.storeVisible === false) return false;
      if (appliedStore === "hidden" && row.storeVisible !== false) return false;
      if (!q) return true;
      const hay = [
        row.businessName,
        row.ownerName,
        row.email,
        row.phone,
        row.city,
        row.state,
        row.pincode,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, appliedQuery, appliedStatus, appliedStore]);

  async function toggleStore(row: PartnerNursery) {
    const next = row.storeVisible === false;
    setBusyId(row.id);
    try {
      const updated = await api<PartnerNursery>(`/admin/partners/${row.id}/store-visibility`, {
        method: "PUT",
        body: { storeVisible: next },
      });
      setItems((prev) => prev.map((item) => (item.id === row.id ? { ...item, ...updated, storeVisible: next } : item)));
      toast.success(next ? "Store is now visible." : "Store is now hidden.");
    } catch (caught) {
      toast.error(getErrorMessage(caught, "Unable to update store"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Partner nurseries"
        subtitle="Open an application to review the full filled KYC form. Approve or reject only after verifying each section."
      />
      <ErrorBanner message={error} />
      <ListToolbar
        query={query}
        onQueryChange={setQuery}
        placeholder="Search nursery, owner, email, phone, city, PIN…"
        onApply={() => {
          setAppliedQuery(query);
          setAppliedStatus(status);
          setAppliedStore(store);
        }}
        onClear={() => {
          setQuery("");
          setStatus("");
          setStore("");
          setAppliedQuery("");
          setAppliedStatus("");
          setAppliedStore("");
        }}
        resultLabel={loading ? undefined : `${filtered.length} of ${items.length} nurseries`}
        filters={
          <>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {STATUS_FILTERS.map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
            <select value={store} onChange={(e) => setStore(e.target.value)}>
              <option value="">All stores</option>
              <option value="visible">Visible</option>
              <option value="hidden">Hidden</option>
            </select>
          </>
        }
      />
      {loading ? (
        <LoadingState />
      ) : (
        <section className="panel data-table">
          <div className="table-head cols-7">
            <span>Nursery</span>
            <span>Contact</span>
            <span>Location</span>
            <span>Status</span>
            <span>Store</span>
            <span>Applied</span>
            <span>Review</span>
          </div>
          {filtered.map((row) => {
            const visible = row.storeVisible !== false;
            return (
              <div className="table-row cols-7" key={row.id}>
                <div>
                  <strong><Link to={`/partners/${row.id}/kyc`}>{row.businessName}</Link></strong>
                  <div className="muted">{row.ownerName}{row.isPlatformOwned ? " · Platform" : ""}{row.payoutEnabled ? " · Payouts on" : ""}{row.adminCommissionPercent != null ? ` · ${row.adminCommissionPercent}%` : ""}</div>
                </div>
                <span>
                  {row.email}
                  <div className="muted">{row.phone}</div>
                </span>
                <span>
                  {row.city}, {row.state}
                  <div className="muted">{row.pincode}</div>
                </span>
                <span>{statusOf(row)}</span>
                <label className="store-switch">
                  <input
                    type="checkbox"
                    checked={visible}
                    disabled={busyId === row.id}
                    onChange={() => void toggleStore(row)}
                    aria-label={visible ? "Hide store" : "Show store"}
                  />
                  <span className="store-switch-track" />
                  <span className="store-switch-label">{visible ? "Visible" : "Hidden"}</span>
                </label>
                <span>{formatDate(row.createdAt)}</span>
                <div>
                  <Link className="primary-button" to={`/partners/${row.id}/kyc`}>Open application</Link>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && <EmptyState message={items.length === 0 ? "No partner applications yet." : "No nurseries match these filters."} />}
        </section>
      )}
    </>
  );
}
