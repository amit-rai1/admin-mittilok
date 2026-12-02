import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ErrorBanner, LoadingState, PageHeader } from "../../components/Layout";
import { api, getApiOrigin, getToken } from "../../lib/api";

type Check = { type: string; typeName: string; status: string; remarks?: string | null };
type Doc = { id: number; documentType: string; originalFileName?: string | null; status: string; adminRemarks?: string | null };
type Kyc = {
  id: number;
  statusName: string;
  payoutEnabled: boolean;
  canApprove: boolean;
  checksCompleted: number;
  checksRequired: number;
  reviewNotes?: string | null;
  account: { contactPersonName?: string; email?: string; loginMobile?: string };
  business: { constitution?: string; storeDisplayName?: string; nurseryName?: string; legalBusinessName?: string };
  tax: { panMasked?: string; gstPath?: string; gstin?: string; gstEnrolmentNumber?: string };
  bank: { accountHolderName?: string; accountMasked?: string; ifsc?: string; bankName?: string; accountType?: string };
  checks: Check[];
  documents: Doc[];
};

const CHECK_STATUSES = ["Verified", "Rejected", "ReuploadRequired", "UnderReview"] as const;

export function PartnerVerificationPage() {
  const { id } = useParams();
  const [data, setData] = useState<Kyc | null>(null);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState("");
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!id) return;
    setError("");
    try {
      const row = await api<Kyc>(`/admin/partners/${id}/kyc`);
      setData(row);
      setNotes(row.reviewNotes ?? "");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load KYC");
    }
  }

  useEffect(() => { void load(); }, [id]);

  async function verify(body: object) {
    if (!id) return;
    setBusy(true); setError("");
    try {
      setData(await api<Kyc>(`/admin/partners/${id}/kyc/verify`, { method: "POST", body }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Update failed");
    } finally { setBusy(false); }
  }

  async function review(status: string) {
    if (!id) return;
    setBusy(true); setError("");
    try {
      setData(await api<Kyc>(`/admin/partners/${id}/review`, { method: "POST", body: { status, notes } }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Review failed");
    } finally { setBusy(false); }
  }

  async function payout(enabled: boolean) {
    if (!id) return;
    setBusy(true); setError("");
    try {
      setData(await api<Kyc>(`/admin/partners/${id}/payout`, { method: "POST", body: { payoutEnabled: enabled } }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Payout update failed");
    } finally { setBusy(false); }
  }

  async function openDoc(docId: number) {
    const token = getToken();
    const res = await fetch(`${getApiOrigin()}/api/admin/partners/${id}/documents/${docId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!res.ok) throw new Error("Could not open document");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  if (!data) return error ? <ErrorBanner message={error} /> : <LoadingState />;

  return (
    <>
      <PageHeader title={`Verify ${data.business.storeDisplayName || data.account.contactPersonName || "seller"}`} subtitle={`${data.statusName} · ${data.business.constitution ?? ""} · ${data.checksCompleted}/${data.checksRequired} checks`} />
      <p><Link to="/partners">Back to partners</Link></p>
      <ErrorBanner message={error} />
      <section className="panel" style={{ display: "grid", gap: 12, padding: 16 }}>
        <p>{data.account.email} · {data.account.loginMobile}</p>
        <p>PAN {data.tax.panMasked ?? "—"} · GST {data.tax.gstPath} {data.tax.gstin ?? data.tax.gstEnrolmentNumber ?? ""}</p>
        <p>Bank {data.bank.accountHolderName} · {data.bank.accountMasked} · {data.bank.ifsc} · {data.bank.accountType}</p>
        <p>Payouts: {data.payoutEnabled ? "Enabled" : "Off"} — approval does not turn payouts on.</p>
        <div>
          {data.checks.map((c) => (
            <div key={c.type} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <strong style={{ minWidth: 140 }}>{c.typeName}</strong>
              <span>{c.status}</span>
              {CHECK_STATUSES.map((st) => (
                <button key={st} type="button" className="outline-button" disabled={busy} onClick={() => void verify({ checkType: c.type, status: st, remarks: remark || null })}>{st}</button>
              ))}
            </div>
          ))}
        </div>
        <div>
          <h3>Documents</h3>
          {data.documents.map((d) => (
            <div key={d.id} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <strong>{d.documentType}</strong>
              <span>{d.status}</span>
              <button type="button" className="outline-button" onClick={() => void openDoc(d.id)}>View / download</button>
              <button type="button" className="outline-button" disabled={busy} onClick={() => void verify({ documentId: d.id, status: "Verified" })}>Approve</button>
              <button type="button" className="outline-button" disabled={busy} onClick={() => void verify({ documentId: d.id, status: "Rejected", remarks: remark || "Rejected" })}>Reject</button>
              <button type="button" className="outline-button" disabled={busy} onClick={() => void verify({ documentId: d.id, status: "ReuploadRequired", remarks: remark || "Please re-upload" })}>Request re-upload</button>
            </div>
          ))}
        </div>
        <input placeholder="Verification remarks / rejection reason" value={remark} onChange={(e) => setRemark(e.target.value)} />
        <textarea placeholder="Overall notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button type="button" disabled={busy} onClick={() => void review("UnderReview")}>Under review</button>
          <button type="button" disabled={busy || !data.canApprove} onClick={() => void review("Approved")}>Approve seller</button>
          <button type="button" disabled={busy} onClick={() => void review("ActionRequired")}>Action required</button>
          <button type="button" disabled={busy} onClick={() => void review("Rejected")}>Reject</button>
          <button type="button" disabled={busy} onClick={() => void review("Suspended")}>Suspend</button>
          <button type="button" disabled={busy} onClick={() => void payout(true)}>Enable payouts</button>
          <button type="button" disabled={busy} onClick={() => void payout(false)}>Disable payouts</button>
        </div>
      </section>
    </>
  );
}
