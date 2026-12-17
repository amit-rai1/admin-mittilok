import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { EmptyState, ErrorBanner, ListToolbar, LoadingState, PageHeader, Pagination } from "../../components/Layout";
import { DEFAULT_PAGE_SIZE, resultRange } from "../../lib/listPaging";
import { api, formatMoney, getErrorMessage, mediaUrl, type PagedResult, type ProductDetail, type ProductListItem } from "../../lib/api";
import { toast } from "../../lib/toast";
import { CommissionCallout } from "../../components/CommissionCallout";

export function PartnerAdoptPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [data, setData] = useState<PagedResult<ProductListItem> | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [stockById, setStockById] = useState<Record<number, string>>({});
  const [priceById, setPriceById] = useState<Record<number, string>>({});
  const [commissionPercent, setCommissionPercent] = useState(0);

  useEffect(() => {
    void api<{ percent: number }>("/partner/commission")
      .then((row) => setCommissionPercent(Number(row.percent) || 0))
      .catch(() => setCommissionPercent(0));
  }, []);

  async function load(nextPage = page, nextQuery = query) {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        pageSize: String(pageSize),
        status: "Active",
      });
      if (nextQuery.trim()) params.set("query", nextQuery.trim());
      setData(await api<PagedResult<ProductListItem>>(`/products?${params}`));
    } catch (caught) {
      const message = getErrorMessage(caught, "Unable to load MittiLok catalog");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(page, query);
  }, [page, pageSize]);

  async function adopt(item: ProductListItem) {
    setBusyId(item.id);
    setError("");
    try {
      const stock = Number(stockById[item.id]);
      const price = Number(priceById[item.id] ?? (item.sellingPrice || item.price));
      const created = await api<ProductDetail>("/partner/products/adopt", {
        method: "POST",
        body: {
          sourceProductId: item.id,
          sellingPrice: Number.isFinite(price) && price > 0 ? price : item.sellingPrice || item.price,
          stockQuantity: Number.isFinite(stock) && stock >= 0 ? Math.floor(stock) : item.stockQuantity,
        },
      });
      toast.success(`Added ${item.name} to your nursery.`);
      navigate(`/partner/products/${created.id}`);
    } catch (caught) {
      const message = getErrorMessage(caught, "Unable to add this product");
      setError(message);
      toast.error(message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Add from MittiLok"
        subtitle={`Copy a live catalog SKU into your nursery. Price, stock, images and copy are yours after adopt. MittiLok admin ${commissionPercent}% applies to your selling price (informational).`}
        actions={
          <Link className="outline-button" to="/partner/products">
            Back to catalog
          </Link>
        }
      />
      <ListToolbar
        query={query}
        onQueryChange={setQuery}
        placeholder="Search MittiLok products…"
        onApply={() => {
          setPage(1);
          void load(1, query);
        }}
        onClear={() => {
          setQuery("");
          setPage(1);
          void load(1, "");
        }}
        resultLabel={data ? resultRange(data.page, data.pageSize, data.totalCount) : undefined}
      />
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingState />
      ) : (
        <section className="panel data-table">
          <div className="table-head cols-6">
            <span>Image</span>
            <span>Name</span>
            <span>MittiLok price</span>
            <span>Your price</span>
            <span>Stock</span>
            <span>Actions</span>
          </div>
          {(data?.items ?? []).map((item) => (
            <div className="table-row cols-6" key={item.id}>
              <div className="thumb-cell">
                {item.thumbnail ? <img src={mediaUrl(item.thumbnail)} alt="" /> : <span className="thumb-placeholder">—</span>}
              </div>
              <div>
                <strong>{item.name}</strong>
                <small>{item.sku}</small>
              </div>
              <div>
                <span>{formatMoney(item.sellingPrice || item.price)}</span>
                <CommissionCallout
                  sellingPrice={item.sellingPrice || item.price}
                  percent={commissionPercent}
                />
              </div>
              <input
                type="number"
                min={0}
                step="0.01"
                value={priceById[item.id] ?? String(item.sellingPrice || item.price)}
                onChange={(e) => setPriceById((prev) => ({ ...prev, [item.id]: e.target.value }))}
              />
              <input
                type="number"
                min={0}
                value={stockById[item.id] ?? String(item.stockQuantity)}
                onChange={(e) => setStockById((prev) => ({ ...prev, [item.id]: e.target.value }))}
              />
              <div className="row-actions">
                <button type="button" className="ghost-btn" disabled={busyId === item.id} onClick={() => void adopt(item)}>
                  Add to my nursery
                </button>
              </div>
            </div>
          ))}
          {(data?.items.length ?? 0) === 0 && <EmptyState message="No MittiLok products found." />}
        </section>
      )}
      {data && (
        <Pagination
          page={data.page}
          pageSize={pageSize}
          totalCount={data.totalCount}
          onChange={setPage}
          onPageSizeChange={(size) => {
            setPage(1);
            setPageSize(size);
          }}
        />
      )}
    </>
  );
}
