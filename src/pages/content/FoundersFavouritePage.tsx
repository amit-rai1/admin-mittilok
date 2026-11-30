import { useEffect, useState } from "react";
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from "../../components/Layout";
import { api, mediaUrl, type HomepageSection, type PagedResult, type ProductListItem } from "../../lib/api";

const SECTION_KEY = "founders-favourite";

function parseIds(configJson?: string | null): number[] {
  if (!configJson?.trim()) return [];
  try {
    const parsed = JSON.parse(configJson) as { productIds?: unknown };
    if (!Array.isArray(parsed.productIds)) return [];
    return parsed.productIds.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0);
  } catch {
    return [];
  }
}

export function FoundersFavouritePage() {
  const [section, setSection] = useState<HomepageSection | null>(null);
  const [picked, setPicked] = useState<ProductListItem[]>([]);
  const [visible, setVisible] = useState(true);
  const [title, setTitle] = useState("Founder's Favourite");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductListItem[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searching, setSearching] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const sections = await api<HomepageSection[]>("/admin/content/sections");
      let row = sections.find((s) => s.key === SECTION_KEY) ?? null;
      if (!row) {
        row = await api<HomepageSection>("/admin/content/sections", {
          method: "POST",
          body: {
            id: 0,
            key: SECTION_KEY,
            title: "Founder's Favourite",
            sectionType: "products",
            configJson: JSON.stringify({ productIds: [] }),
            displayOrder: 2,
            isEnabled: true,
          },
        });
      }
      setSection(row);
      setTitle(row.title || "Founder's Favourite");
      setVisible(row.isEnabled);
      const ids = parseIds(row.configJson);
      if (!ids.length) {
        setPicked([]);
        return;
      }
      const listed = await api<PagedResult<ProductListItem>>(
        `/products?ids=${ids.join(",")}&pageSize=${Math.max(ids.length, 1)}&includeDrafts=true`,
      );
      const byId = new Map((listed.items ?? []).map((p) => [p.id, p]));
      setPicked(ids.map((id) => byId.get(id)).filter((p): p is ProductListItem => Boolean(p)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load Founder's Favourite");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function search() {
    setSearching(true);
    setError("");
    try {
      const listed = await api<PagedResult<ProductListItem>>(
        `/products?query=${encodeURIComponent(query.trim())}&pageSize=12&includeDrafts=true`,
      );
      setResults(listed.items ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to search products");
    } finally {
      setSearching(false);
    }
  }

  function addProduct(product: ProductListItem) {
    setPicked((prev) => (prev.some((p) => p.id === product.id) ? prev : [...prev, product]));
  }

  function move(id: number, dir: -1 | 1) {
    setPicked((prev) => {
      const index = prev.findIndex((p) => p.id === id);
      const next = index + dir;
      if (index < 0 || next < 0 || next >= prev.length) return prev;
      const copy = [...prev];
      const [row] = copy.splice(index, 1);
      copy.splice(next, 0, row);
      return copy;
    });
  }

  async function save() {
    if (!section) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const saved = await api<HomepageSection>("/admin/content/sections", {
        method: "POST",
        body: {
          ...section,
          title: title.trim() || "Founder's Favourite",
          isEnabled: visible,
          configJson: JSON.stringify({ productIds: picked.map((p) => p.id) }),
        },
      });
      setSection(saved);
      setMessage(visible ? "Founder's Favourite saved. It is visible on the website." : "Saved. This section is hidden on the website.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Founder's Favourite"
        subtitle="Pick existing catalog products for the homepage rail. Hide the whole section without deleting it."
      />
      <ErrorBanner message={error} />
      {message && <div className="success">{message}</div>}
      {loading ? (
        <LoadingState />
      ) : (
        <div style={{ display: "grid", gap: 16, maxWidth: 860 }}>
          <section className="panel" style={{ padding: 16, display: "grid", gap: 12 }}>
            <label>
              Section title
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="check-row">
              <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
              Visible on website
            </label>
            <p className="muted" style={{ margin: 0 }}>
              Uncheck to hide the rail on the storefront. Products stay saved.
            </p>
          </section>

          <section className="panel" style={{ padding: 16, display: "grid", gap: 12 }}>
            <h3 style={{ margin: 0 }}>Selected products</h3>
            {picked.length === 0 && <EmptyState message="No products selected yet." />}
            {picked.map((product, index) => (
              <div key={product.id} className="stack-row" style={{ alignItems: "center", gap: 10 }}>
                <img src={mediaUrl(product.thumbnail)} alt="" width={48} height={48} style={{ objectFit: "contain", background: "#edf4e8", borderRadius: 8 }} />
                <div style={{ flex: 1 }}>
                  <strong>{product.name}</strong>
                  <div className="muted">{product.sku}</div>
                </div>
                <button type="button" className="outline-button" disabled={index === 0} onClick={() => move(product.id, -1)}>
                  Up
                </button>
                <button type="button" className="outline-button" disabled={index === picked.length - 1} onClick={() => move(product.id, 1)}>
                  Down
                </button>
                <button type="button" className="outline-button" onClick={() => setPicked((prev) => prev.filter((p) => p.id !== product.id))}>
                  Remove
                </button>
              </div>
            ))}
          </section>

          <section className="panel" style={{ padding: 16, display: "grid", gap: 12 }}>
            <h3 style={{ margin: 0 }}>Add from catalog</h3>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or SKU"
                onKeyDown={(e) => {
                  if (e.key === "Enter") void search();
                }}
                style={{ flex: 1, minWidth: 200 }}
              />
              <button type="button" className="primary-button" disabled={searching} onClick={() => void search()}>
                {searching ? "Searching…" : "Search"}
              </button>
            </div>
            {results.map((product) => (
              <div key={product.id} className="stack-row" style={{ alignItems: "center", gap: 10 }}>
                <img src={mediaUrl(product.thumbnail)} alt="" width={40} height={40} style={{ objectFit: "contain", background: "#edf4e8", borderRadius: 8 }} />
                <span style={{ flex: 1 }}>{product.name}</span>
                <button type="button" className="outline-button" onClick={() => addProduct(product)}>
                  Add
                </button>
              </div>
            ))}
          </section>

          <div>
            <button type="button" className="primary-button" disabled={saving} onClick={() => void save()}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
