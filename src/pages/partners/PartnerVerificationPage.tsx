import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { ErrorBanner, LoadingState, PageHeader } from "../../components/Layout";
import { api, formatDate, getApiOrigin, getErrorMessage, getToken, mediaUrl } from "../../lib/api";
import { toast } from "../../lib/toast";

type Check = { type: string; typeName: string; status: string; remarks?: string | null; verifiedOn?: string | null };
type Doc = { id: number; documentType: string; originalFileName?: string | null; status: string; adminRemarks?: string | null };
type Address = {
  addressType: string;
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  pincode?: string;
  district?: string;
  proofType?: string;
};
type Person = { name?: string; designation?: string; mobile?: string; email?: string; isPrimarySignatory?: boolean };
type Kyc = {
  id: number;
  statusName: string;
  payoutEnabled: boolean;
  adminCommissionPercent?: number | null;
  canApprove: boolean;
  checksCompleted: number;
  checksRequired: number;
  lastCompletedStep?: number;
  declarationsAcceptedAt?: string | null;
  reviewNotes?: string | null;
  account: {
    contactPersonName?: string;
    email?: string;
    loginMobile?: string;
    designation?: string;
    preferredLanguage?: string;
    alternateMobile?: string;
  };
  business: {
    constitution?: string;
    storeDisplayName?: string;
    nurseryName?: string;
    legalBusinessName?: string;
    businessType?: string;
    description?: string;
    plantCategoriesJson?: string;
    deliveryRadius?: string;
    openingTime?: string;
    closingTime?: string;
    mainImagePath?: string;
    wholesaleAvailable?: boolean;
    retailAvailable?: boolean;
    homeDeliveryAvailable?: boolean;
    pickupAvailable?: boolean;
    cin?: string;
    llpin?: string;
  };
  authorizedPeople?: Person[];
  tax: {
    pan?: string;
    panMasked?: string;
    panHolderName?: string;
    gstPath?: string;
    gstin?: string;
    gstLegalName?: string;
    gstRegistrationType?: string;
    gstState?: string;
    gstExemptionReason?: string;
    sellingState?: string;
    expectedAnnualTurnover?: string;
    previousFyTurnover?: string;
    currentFyTurnover?: string;
    gstEnrolmentNumber?: string;
    singleStateDeclaration?: boolean;
  };
  addresses?: Address[];
  bank: {
    accountHolderName?: string;
    accountNumber?: string;
    accountMasked?: string;
    ifsc?: string;
    bankName?: string;
    branchName?: string;
    accountType?: string;
  };
  checks: Check[];
  documents: Doc[];
  requiredDocuments?: string[];
};

const DECLARATIONS = [
  "All provided business details are correct",
  "I am authorized to register this business",
  "Submitted PAN and business documents are genuine",
  "Bank account belongs to me/my business or is permitted for settlement",
  "I agree to MittiLok Seller Terms",
  "I agree to the Privacy Policy",
  "I agree to the Seller Commission and Settlement Policy",
  "I will sell legally sourced plants and products",
  "I will maintain accurate stock and product information",
  "I will comply with applicable GST and tax laws",
];

function dash(value?: string | number | boolean | null) {
  if (value === true) return "Yes";
  if (value === false) return "No";
  if (value === 0) return "0";
  if (value == null || String(value).trim() === "") return "—";
  return String(value);
}

function asText(value: unknown) {
  if (value == null) return "";
  return String(value);
}

function badgeClass(status?: string) {
  const key = (status ?? "").toLowerCase();
  if (key.includes("verif")) return "kyc-badge verified";
  if (key.includes("reject")) return "kyc-badge rejected";
  if (key.includes("reupload") || key.includes("pending") || key.includes("under")) return "kyc-badge warn";
  return "kyc-badge";
}

function parseCategories(raw?: string | null) {
  if (!raw) return "—";
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) return parsed.filter(Boolean).join(", ") || "—";
  } catch { /* comma list */ }
  return raw;
}

function Field({ label, value, span }: { label: string; value?: ReactNode; span?: boolean }) {
  return (
    <div className={span ? "kyc-dl span-2" : "kyc-dl"}>
      <dt>{label}</dt>
      <dd>{value ?? "—"}</dd>
    </div>
  );
}

function findCheck(checks: Check[], type: string) {
  return checks.find((c) => asText(c.type) === type || c.typeName === type);
}

function addressOf(list: Address[] | undefined, type: string) {
  return list?.find((a) => asText(a.addressType) === type);
}

function formatAddress(row?: Address) {
  if (!row) return "—";
  return [row.line1, row.line2, row.city, row.district, row.state, row.pincode].filter(Boolean).join(", ") || "—";
}

function Section({
  title,
  check,
  busy,
  onVerify,
  children,
}: {
  title: string;
  check?: Check;
  busy: boolean;
  onVerify: (type: string, status: string) => void;
  children: ReactNode;
}) {
  return (
    <section className="panel kyc-section">
      <div className="kyc-section-head">
        <h3>
          {title}{" "}
          {check ? <span className={badgeClass(check.status)}>{check.status}</span> : null}
        </h3>
        {check ? (
          <div className="kyc-section-actions">
            <button type="button" className="outline-button" disabled={busy} onClick={() => onVerify(asText(check.type), "Verified")}>Verify</button>
            <button type="button" className="outline-button" disabled={busy} onClick={() => onVerify(asText(check.type), "Rejected")}>Reject</button>
            <button type="button" className="outline-button" disabled={busy} onClick={() => onVerify(asText(check.type), "ReuploadRequired")}>Re-upload</button>
          </div>
        ) : null}
      </div>
      {check?.remarks ? <p className="muted">Remarks: {check.remarks}</p> : null}
      <div className="kyc-fields">{children}</div>
    </section>
  );
}

export function PartnerVerificationPage() {
  const { id } = useParams();
  const [data, setData] = useState<Kyc | null>(null);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState("");
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const [commission, setCommission] = useState("");
  const [previews, setPreviews] = useState<Record<number, string>>({});

  async function load() {
    if (!id) return;
    setError("");
    try {
      const row = await api<Kyc>(`/admin/partners/${id}/kyc`);
      setData(row);
      setNotes(row.reviewNotes ?? "");
      setCommission(row.adminCommissionPercent == null ? "" : String(row.adminCommissionPercent));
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
      if (status === "UnderReview") toast.success("Application marked under review.");
      else toast.success(`Application marked ${status}. An email with login credentials was sent to the nursery.`);
    } catch (caught) {
      setError(getErrorMessage(caught, "Review failed"));
    } finally { setBusy(false); }
  }

  async function resubmit() {
    if (!id) return;
    const ok = window.confirm(
      "This clears the KYC form so the supplier can start Sell with us again with the same email and mobile. Continue?",
    );
    if (!ok) return;
    setBusy(true); setError("");
    try {
      setData(await api<Kyc>(`/admin/partners/${id}/kyc/resubmit`, { method: "POST" }));
      toast.success("Application reopened. Login credentials were emailed to the nursery.");
    } catch (caught) {
      setError(getErrorMessage(caught, "Unable to reopen application"));
      toast.error(getErrorMessage(caught, "Unable to reopen application"));
    } finally { setBusy(false); }
  }

  async function saveCommission() {
    if (!id) return;
    setBusy(true); setError("");
    try {
      const trimmed = commission.trim();
      const percent = trimmed === "" ? null : Number(trimmed);
      if (percent != null && (!Number.isFinite(percent) || percent < 0 || percent > 100)) {
        setError("Commission percent must be between 0 and 100, or empty for the Settings default.");
        setBusy(false);
        return;
      }
      setData(await api<Kyc>(`/admin/partners/${id}/commission`, { method: "POST", body: { percent } }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Commission update failed");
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

  async function fetchDoc(docId: number) {
    const token = getToken();
    const res = await fetch(`${getApiOrigin()}/api/admin/partners/${id}/documents/${docId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!res.ok) throw new Error("Could not open document");
    return res.blob();
  }

  async function openDoc(docId: number) {
    try {
      const blob = await fetchDoc(docId);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open document");
    }
  }

  async function previewDoc(doc: Doc) {
    if (previews[doc.id]) return;
    try {
      const blob = await fetchDoc(doc.id);
      if (!blob.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif)$/i.test(doc.originalFileName ?? "")) return;
      setPreviews((prev) => ({ ...prev, [doc.id]: URL.createObjectURL(blob) }));
    } catch {
      /* preview optional */
    }
  }

  const docs = data?.documents ?? [];
  useEffect(() => {
    docs.forEach((doc) => { void previewDoc(doc); });
  }, [data?.id, docs.map((d) => d.id).join(",")]);

  const title = useMemo(
    () => data?.business.storeDisplayName || data?.account.contactPersonName || "seller",
    [data],
  );

  if (!data) return error ? <ErrorBanner message={error} /> : <LoadingState />;

  const a = data.account;
  const b = data.business;
  const t = data.tax;
  const bank = data.bank;
  const checks = data.checks ?? [];
  const required = data.requiredDocuments ?? [];
  const missingDocs = required.filter((type) => !docs.some((d) => d.documentType === type));

  return (
    <div className="kyc-review">
      <PageHeader
        title={`Verify ${title}`}
        subtitle={`${data.statusName} · ${dash(b.constitution)} · ${data.checksCompleted}/${data.checksRequired} checks · Payouts ${data.payoutEnabled ? "on" : "off"} · Admin ${data.adminCommissionPercent ?? "default"}%`}
      />
      <Link className="kyc-review-back" to="/partners">Back to partners</Link>
      <ErrorBanner message={error} />

      <Section title="1. Account" check={findCheck(checks, "Contact")} busy={busy} onVerify={(type, status) => void verify({ checkType: type, status, remarks: remark || null })}>
        <Field label="Contact person" value={dash(a.contactPersonName)} />
        <Field label="Designation" value={dash(a.designation)} />
        <Field label="Email" value={dash(a.email)} />
        <Field label="Login mobile" value={dash(a.loginMobile)} />
        <Field label="Preferred language" value={dash(a.preferredLanguage)} />
        <Field label="Alternate mobile" value={dash(a.alternateMobile)} />
      </Section>

      <Section title="2. Nursery" check={findCheck(checks, "Business")} busy={busy} onVerify={(type, status) => void verify({ checkType: type, status, remarks: remark || null })}>
        <Field label="Legal business name" value={dash(b.legalBusinessName)} />
        <Field label="Store display name" value={dash(b.storeDisplayName)} />
        <Field label="Nursery name" value={dash(b.nurseryName)} />
        <Field label="Business type" value={dash(b.businessType)} />
        <Field label="Description" value={dash(b.description)} span />
        <Field label="Plant categories" value={parseCategories(b.plantCategoriesJson)} />
        <Field label="Delivery radius" value={dash(b.deliveryRadius)} />
        <Field label="Opening" value={dash(b.openingTime)} />
        <Field label="Closing" value={dash(b.closingTime)} />
        <Field label="Retail" value={dash(b.retailAvailable)} />
        <Field label="Wholesale" value={dash(b.wholesaleAvailable)} />
        <Field label="Home delivery" value={dash(b.homeDeliveryAvailable)} />
        <Field label="Pickup" value={dash(b.pickupAvailable)} />
        <div className="kyc-dl span-2">
          <dt>Main nursery image</dt>
          <dd>
            {b.mainImagePath
              ? <img className="kyc-photo" src={mediaUrl(b.mainImagePath)} alt="Nursery" />
              : "—"}
          </dd>
        </div>
      </Section>

      <Section title="Nursery photos check" check={findCheck(checks, "NurseryPhotos")} busy={busy} onVerify={(type, status) => void verify({ checkType: type, status, remarks: remark || null })}>
        <Field label="Photo on file" value={b.mainImagePath ? "Uploaded" : "Missing"} />
      </Section>

      <Section title="3. Constitution" check={findCheck(checks, "Business")} busy={busy} onVerify={(type, status) => void verify({ checkType: type, status, remarks: remark || null })}>
        <Field label="Constitution" value={dash(b.constitution)} />
        <Field label="CIN" value={dash(b.cin)} />
        <Field label="LLPIN" value={dash(b.llpin)} />
        <div className="kyc-dl span-2">
          <dt>Authorized people</dt>
          <dd>
            {(data.authorizedPeople ?? []).length === 0
              ? "—"
              : (data.authorizedPeople ?? []).map((p) => (
                <div key={`${p.email}-${p.mobile}`}>{[p.name, p.designation, p.mobile, p.email, p.isPrimarySignatory ? "Primary" : null].filter(Boolean).join(" · ")}</div>
              ))}
          </dd>
        </div>
      </Section>

      <Section title="4. PAN" check={findCheck(checks, "Pan")} busy={busy} onVerify={(type, status) => void verify({ checkType: type, status, remarks: remark || null })}>
        <Field label="PAN" value={dash(t.pan || t.panMasked)} />
        <Field label="Name on PAN" value={dash(t.panHolderName)} />
      </Section>

      <Section title="5. GST" check={findCheck(checks, "Gst")} busy={busy} onVerify={(type, status) => void verify({ checkType: type, status, remarks: remark || null })}>
        <Field label="GST path" value={dash(t.gstPath)} />
        {asText(t.gstPath) === "Registered" ? (
          <>
            <Field label="GSTIN" value={dash(t.gstin)} />
            <Field label="GST legal name" value={dash(t.gstLegalName)} />
            <Field label="Registration type" value={dash(t.gstRegistrationType)} />
            <Field label="GST state" value={dash(t.gstState)} />
          </>
        ) : (
          <>
            <Field label="Selling state" value={dash(t.sellingState)} />
            <Field label="Reason" value={dash(t.gstExemptionReason)} />
            <Field label="Expected annual turnover" value={dash(t.expectedAnnualTurnover)} />
            <Field label="Previous FY turnover" value={dash(t.previousFyTurnover)} />
            <Field label="Current FY turnover" value={dash(t.currentFyTurnover)} />
            <Field label="Enrolment number" value={dash(t.gstEnrolmentNumber)} />
            <Field label="Single-state only" value={dash(t.singleStateDeclaration)} />
          </>
        )}
      </Section>

      <Section title="6. Addresses" check={findCheck(checks, "Address")} busy={busy} onVerify={(type, status) => void verify({ checkType: type, status, remarks: remark || null })}>
        <Field label="Registered" value={formatAddress(addressOf(data.addresses, "Registered"))} span />
        <Field label="Nursery" value={formatAddress(addressOf(data.addresses, "Nursery"))} span />
        <Field label="Pickup" value={formatAddress(addressOf(data.addresses, "Pickup"))} span />
        <Field label="Return" value={formatAddress(addressOf(data.addresses, "Return"))} span />
      </Section>

      <Section title="7. Bank" check={findCheck(checks, "Bank")} busy={busy} onVerify={(type, status) => void verify({ checkType: type, status, remarks: remark || null })}>
        <Field label="Account holder" value={dash(bank.accountHolderName)} />
        <Field label="Account type" value={dash(bank.accountType)} />
        <Field label="Account number" value={dash(bank.accountNumber || bank.accountMasked)} />
        <Field label="IFSC" value={dash(bank.ifsc)} />
        <Field label="Bank" value={dash(bank.bankName)} />
        <Field label="Branch" value={dash(bank.branchName)} />
      </Section>

      <section className="panel kyc-section">
        <div className="kyc-section-head">
          <h3>
            8. Documents {findCheck(checks, "Identity") ? <span className={badgeClass(findCheck(checks, "Identity")?.status)}>Identity: {findCheck(checks, "Identity")?.status}</span> : null}
          </h3>
          {findCheck(checks, "Identity") ? (
            <div className="kyc-section-actions">
              <button type="button" className="outline-button" disabled={busy} onClick={() => void verify({ checkType: "Identity", status: "Verified", remarks: remark || null })}>Verify identity</button>
              <button type="button" className="outline-button" disabled={busy} onClick={() => void verify({ checkType: "Identity", status: "Rejected", remarks: remark || null })}>Reject identity</button>
            </div>
          ) : null}
        </div>
        {docs.map((doc) => (
          <div className="kyc-doc-row" key={doc.id}>
            <div>
              <strong>{doc.documentType}</strong> <span className={badgeClass(doc.status)}>{doc.status}</span>
              <div className="muted">{doc.originalFileName || "File"}{doc.adminRemarks ? ` · ${doc.adminRemarks}` : ""}</div>
              {previews[doc.id] ? <img className="kyc-doc-preview" src={previews[doc.id]} alt={doc.documentType} /> : null}
            </div>
            <div className="kyc-section-actions">
              <button type="button" className="outline-button" onClick={() => void openDoc(doc.id)}>View / download</button>
              <button type="button" className="outline-button" disabled={busy} onClick={() => void verify({ documentId: doc.id, status: "Verified" })}>Approve</button>
              <button type="button" className="outline-button" disabled={busy} onClick={() => void verify({ documentId: doc.id, status: "Rejected", remarks: remark || "Rejected" })}>Reject</button>
              <button type="button" className="outline-button" disabled={busy} onClick={() => void verify({ documentId: doc.id, status: "ReuploadRequired", remarks: remark || "Please re-upload" })}>Request re-upload</button>
            </div>
          </div>
        ))}
        {missingDocs.map((type) => (
          <div className="kyc-doc-row" key={type}>
            <div><strong>{type}</strong> <span className="kyc-badge warn">Missing</span></div>
          </div>
        ))}
        {docs.length === 0 && missingDocs.length === 0 ? <p className="muted">No documents uploaded.</p> : null}
      </section>

      <Section title="9. Declarations" check={findCheck(checks, "Declarations")} busy={busy} onVerify={(type, status) => void verify({ checkType: type, status, remarks: remark || null })}>
        <Field label="Accepted at" value={data.declarationsAcceptedAt ? formatDate(data.declarationsAcceptedAt) : "Not accepted"} span />
        <div className="kyc-dl span-2">
          <dt>Seller declarations</dt>
          <dd>
            <ul className="kyc-decl-list">
              {DECLARATIONS.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </dd>
        </div>
      </Section>

      <div className="kyc-sticky">
        <input placeholder="Verification remarks / rejection reason (used on Verify / Reject / Re-upload)" value={remark} onChange={(e) => setRemark(e.target.value)} />
        <textarea placeholder="Overall review notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div style={{ display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap", marginBottom: 8 }}>
          <label style={{ display: "grid", gap: 4 }}>
            <span className="muted">MittiLok admin % (empty = Settings default)</span>
            <input
              type="number"
              min={0}
              max={100}
              step="0.1"
              value={commission}
              onChange={(e) => setCommission(e.target.value)}
              style={{ maxWidth: 160 }}
            />
          </label>
          <button type="button" className="outline-button" disabled={busy} onClick={() => void saveCommission()}>Save commission</button>
        </div>
        <div className="kyc-sticky-actions">
          <button type="button" className="outline-button" disabled={busy} onClick={() => void review("UnderReview")}>Under review</button>
          <button type="button" className="primary-button" disabled={busy || !data.canApprove} onClick={() => void review("Approved")}>Approve seller</button>
          <button type="button" className="outline-button" disabled={busy} onClick={() => void review("ActionRequired")}>Action required</button>
          <button type="button" className="outline-button" disabled={busy} onClick={() => void review("Rejected")}>Reject</button>
          <button type="button" className="outline-button" disabled={busy} onClick={() => void review("Suspended")}>Suspend</button>
          {data.statusName !== "Approved" && data.statusName !== "Suspended" ? (
            <button type="button" className="outline-button" disabled={busy} onClick={() => void resubmit()}>Resubmit application</button>
          ) : null}
          <button type="button" className="outline-button" disabled={busy} onClick={() => void payout(true)}>Enable payouts</button>
          <button type="button" className="outline-button" disabled={busy} onClick={() => void payout(false)}>Disable payouts</button>
        </div>
        {!data.canApprove ? <p className="muted">Approve stays disabled until every required check is Verified.</p> : null}
      </div>
    </div>
  );
}
