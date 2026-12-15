import { useEffect, useMemo, useState, type FormEvent } from "react";
import { EmptyState, ErrorBanner, ListToolbar, LoadingState, PageHeader, Pagination } from "../../components/Layout";
import { DEFAULT_PAGE_SIZE, paginateLocal, resultRange } from "../../lib/listPaging";
import { api, type Setting } from "../../lib/api";

export function SettingsPage() {
  const [items, setItems] = useState<Setting[]>([]);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [group, setGroup] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [keyName, setKeyName] = useState("");
  const [value, setValue] = useState("");
  const [groupName, setGroupName] = useState("general");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [whatsAppNumber, setWhatsAppNumber] = useState("");
  const [shippingCharge, setShippingCharge] = useState("79");
  const [freeShippingThreshold, setFreeShippingThreshold] = useState("999");
  const [marketplaceEnabled, setMarketplaceEnabled] = useState(false);
  const [adminCommissionPercent, setAdminCommissionPercent] = useState("10");

  async function load(nextGroup = group) {
    setLoading(true);
    setError("");
    try {
      const qs = nextGroup ? `?group=${encodeURIComponent(nextGroup)}` : "";
      const list = await api<Setting[]>(`/admin/settings${qs}`);
      setItems(list);
      const saved = list.find((item) => item.key === "admin.whatsapp");
      if (saved || !nextGroup) setWhatsAppNumber(saved?.value ?? "");
      const charge = list.find((item) => item.key === "shipping.charge");
      const threshold =
        list.find((item) => item.key === "shipping.freeThreshold") ??
        list.find((item) => item.key === "FreeShippingThreshold");
      if (!nextGroup || nextGroup === "Shipping" || charge || threshold) {
        if (charge) setShippingCharge(charge.value ?? "79");
        if (threshold) setFreeShippingThreshold(threshold.value ?? "999");
      }
      const marketplace = list.find((item) => item.key === "marketplace.enabled");
      if (marketplace) setMarketplaceEnabled(marketplace.value === "true");
      const commission = list.find((item) => item.key === "marketplace.adminCommissionPercent");
      if (commission) setAdminCommissionPercent(commission.value ?? "10");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load settings");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const paged = useMemo(
    () =>
      paginateLocal(items, page, pageSize, appliedQuery, (item, q) =>
        `${item.key} ${item.value ?? ""} ${item.group ?? ""}`.toLowerCase().includes(q),
      ),
    [items, page, pageSize, appliedQuery],
  );

  async function saveWhatsApp() {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const existing = items.find((item) => item.key === "admin.whatsapp");
      await api("/admin/settings", {
        method: "PUT",
        body: {
          id: existing?.id ?? 0,
          key: "admin.whatsapp",
          value: whatsAppNumber.trim(),
          group: existing?.group || "general",
        },
      });
      setMessage("WhatsApp number saved.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save WhatsApp number");
    } finally {
      setSaving(false);
    }
  }

  async function saveShipping() {
    setSaving(true);
    setError("");
    setMessage("");
    const charge = Number(shippingCharge);
    const threshold = Number(freeShippingThreshold);
    if (!Number.isFinite(charge) || charge < 0 || !Number.isFinite(threshold) || threshold < 0) {
      setError("Enter valid shipping charge and free threshold amounts.");
      setSaving(false);
      return;
    }
    try {
      const chargeExisting = items.find((item) => item.key === "shipping.charge");
      const thresholdExisting =
        items.find((item) => item.key === "shipping.freeThreshold") ??
        items.find((item) => item.key === "FreeShippingThreshold");
      await api("/admin/settings", {
        method: "PUT",
        body: {
          id: chargeExisting?.id ?? 0,
          key: "shipping.charge",
          value: String(charge),
          group: chargeExisting?.group || "Shipping",
        },
      });
      await api("/admin/settings", {
        method: "PUT",
        body: {
          id: thresholdExisting?.key === "shipping.freeThreshold" ? thresholdExisting.id : 0,
          key: "shipping.freeThreshold",
          value: String(threshold),
          group: "Shipping",
        },
      });
      // Keep legacy key in sync for older readers.
      const legacy = items.find((item) => item.key === "FreeShippingThreshold");
      if (legacy) {
        await api("/admin/settings", {
          method: "PUT",
          body: { ...legacy, value: String(threshold) },
        });
      }
      setMessage("Shipping settings saved.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save shipping settings");
    } finally {
      setSaving(false);
    }
  }

  async function saveMarketplace() {
    setSaving(true);
    setError("");
    setMessage("");
    const percent = Number(adminCommissionPercent);
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      setError("Enter a MittiLok admin percent between 0 and 100.");
      setSaving(false);
      return;
    }
    try {
      const existing = items.find((item) => item.key === "marketplace.enabled");
      const commissionExisting = items.find((item) => item.key === "marketplace.adminCommissionPercent");
      await api("/admin/settings", {
        method: "PUT",
        body: {
          id: existing?.id ?? 0,
          key: "marketplace.enabled",
          value: marketplaceEnabled ? "true" : "false",
          group: existing?.group || "Marketplace",
        },
      });
      await api("/admin/settings", {
        method: "PUT",
        body: {
          id: commissionExisting?.id ?? 0,
          key: "marketplace.adminCommissionPercent",
          value: String(percent),
          group: commissionExisting?.group || "Marketplace",
        },
      });
      setMessage("Marketplace settings saved. Partners see the admin percent on add and adopt product.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save marketplace setting");
    } finally {
      setSaving(false);
    }
  }

  async function saveRow(setting: Setting) {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await api("/admin/settings", { method: "PUT", body: setting });
      setMessage("Setting saved.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save setting");
    } finally {
      setSaving(false);
    }
  }

  async function createSetting(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await api("/admin/settings", {
        method: "PUT",
        body: { id: 0, key: keyName, value, group: groupName },
      });
      setKeyName("");
      setValue("");
      setGroupName("general");
      setFormOpen(false);
      setMessage("Setting created.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to create setting");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Key/value configuration for the platform."
        actions={
          <button type="button" className="primary-button" onClick={() => setFormOpen(true)}>
            + Add setting
          </button>
        }
      />
      <ListToolbar
        query={query}
        onQueryChange={setQuery}
        placeholder="Search key, value…"
        filters={
          <input
            className="search-input"
            placeholder="Filter by group…"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            style={{ maxWidth: 160 }}
          />
        }
        onApply={() => {
          setPage(1);
          setAppliedQuery(query);
          void load(group);
        }}
        onClear={() => {
          setQuery("");
          setAppliedQuery("");
          setGroup("");
          setPage(1);
          void load("");
        }}
        resultLabel={resultRange(paged.page, paged.pageSize, paged.totalCount)}
      />
      <ErrorBanner message={error} />
      {message && <div className="success">{message}</div>}
      <section className="panel" style={{ marginBottom: 16, display: "grid", gap: 10, padding: 16 }}>
        <h3 style={{ margin: 0 }}>Shipping</h3>
        <p className="muted" style={{ margin: 0 }}>
          Flat shipping charge when the cart is below the free-shipping threshold. Used on cart and checkout.
        </p>
        <div style={{ display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap" }}>
          <label style={{ display: "grid", gap: 4 }}>
            <span className="muted">Shipping charge (₹)</span>
            <input
              type="number"
              min={0}
              step="1"
              value={shippingCharge}
              onChange={(e) => setShippingCharge(e.target.value)}
              style={{ maxWidth: 160 }}
            />
          </label>
          <label style={{ display: "grid", gap: 4 }}>
            <span className="muted">Free shipping from (₹)</span>
            <input
              type="number"
              min={0}
              step="1"
              value={freeShippingThreshold}
              onChange={(e) => setFreeShippingThreshold(e.target.value)}
              style={{ maxWidth: 180 }}
            />
          </label>
          <button type="button" className="primary-button" disabled={saving} onClick={() => void saveShipping()}>
            Save shipping
          </button>
        </div>
      </section>
      <section className="panel" style={{ marginBottom: 16, display: "grid", gap: 10, padding: 16 }}>
        <h3 style={{ margin: 0 }}>Marketplace</h3>
        <p className="muted" style={{ margin: 0 }}>
          Partner applications are always available. The admin percent is shown on partner add-product and Add from
          MittiLok. It does not change checkout yet.
        </p>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={marketplaceEnabled}
            onChange={(e) => setMarketplaceEnabled(e.target.checked)}
          />
          marketplace.enabled
        </label>
        <div style={{ display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap" }}>
          <label style={{ display: "grid", gap: 4 }}>
            <span className="muted">MittiLok admin %</span>
            <input
              type="number"
              min={0}
              max={100}
              step="0.1"
              value={adminCommissionPercent}
              onChange={(e) => setAdminCommissionPercent(e.target.value)}
              style={{ maxWidth: 160 }}
            />
          </label>
          <button type="button" className="primary-button" disabled={saving} onClick={() => void saveMarketplace()}>
            Save marketplace
          </button>
        </div>
      </section>
      <section className="panel" style={{ marginBottom: 16, display: "grid", gap: 10, padding: 16 }}>
        <h3 style={{ margin: 0 }}>Admin WhatsApp number</h3>
        <p className="muted" style={{ margin: 0 }}>
          Festival and checkout orders open WhatsApp on this number. Leave it empty to use 7905995960.
        </p>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <input
            value={whatsAppNumber}
            onChange={(e) => setWhatsAppNumber(e.target.value)}
            placeholder="7905995960"
            inputMode="tel"
            style={{ maxWidth: 240 }}
          />
          <button type="button" className="primary-button" disabled={saving} onClick={() => void saveWhatsApp()}>
            Save number
          </button>
        </div>
      </section>
      {loading ? (
        <LoadingState />
      ) : (
        <section className="panel data-table">
          <div className="table-head cols-4">
            <span>Key</span>
            <span>Value</span>
            <span>Group</span>
            <span>Actions</span>
          </div>
          {paged.items.map((item) => (
            <div className="table-row cols-4" key={item.id}>
              <strong>{item.key}</strong>
              <input
                value={item.value ?? ""}
                onChange={(e) =>
                  setItems((prev) =>
                    prev.map((row) => (row.id === item.id ? { ...row, value: e.target.value } : row)),
                  )
                }
              />
              <span>{item.group || "—"}</span>
              <button type="button" className="primary-button" disabled={saving} onClick={() => void saveRow(item)}>
                Save
              </button>
            </div>
          ))}
          {paged.items.length === 0 && <EmptyState message="No settings found." />}
        </section>
      )}
      <Pagination
        page={paged.page}
        pageSize={paged.pageSize}
        totalCount={paged.totalCount}
        onChange={setPage}
        onPageSizeChange={(size) => {
          setPage(1);
          setPageSize(size);
        }}
      />

      {formOpen && (
        <div className="modal-backdrop" onClick={() => setFormOpen(false)}>
          <form className="modal panel" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void createSetting(e)}>
            <div className="panel-heading">
              <div>
                <p className="kicker">Create</p>
                <h3>New setting</h3>
              </div>
              <button type="button" className="icon-only" onClick={() => setFormOpen(false)} aria-label="Close">
                ×
              </button>
            </div>
            <ErrorBanner message={error} />
            <label>
              Key
              <input value={keyName} onChange={(e) => setKeyName(e.target.value)} required />
            </label>
            <label>
              Group
              <input value={groupName} onChange={(e) => setGroupName(e.target.value)} />
            </label>
            <label>
              Value
              <input value={value} onChange={(e) => setValue(e.target.value)} required />
            </label>
            <div className="form-actions">
              <button type="button" className="outline-button" onClick={() => setFormOpen(false)}>
                Cancel
              </button>
              <button className="primary-button" disabled={saving}>
                {saving ? "Saving…" : "Create setting"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
