import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from "../../components/Layout";
import { api, formatDate, type PartnerNursery } from "../../lib/api";

export function PartnersPage() {
  const [items, setItems] = useState<PartnerNursery[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError("");
    try {
      setItems(await api<PartnerNursery[]>("/admin/partners"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load partners");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <>
      <PageHeader
        title="Partner nurseries"
        subtitle="Open an application to review the full filled KYC form. Approve or reject only after verifying each section."
      />
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingState />
      ) : (
        <section className="panel data-table">
          <div className="table-head cols-6">
            <span>Nursery</span>
            <span>Contact</span>
            <span>Location</span>
            <span>Status</span>
            <span>Applied</span>
            <span>Review</span>
          </div>
          {items.map((row) => (
            <div className="table-row cols-6" key={row.id}>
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
              <span>{row.statusName || String(row.status)}</span>
              <span>{formatDate(row.createdAt)}</span>
              <div>
                <Link className="primary-button" to={`/partners/${row.id}/kyc`}>Open application</Link>
              </div>
            </div>
          ))}
          {items.length === 0 && <EmptyState message="No partner applications yet." />}
        </section>
      )}
    </>
  );
}
