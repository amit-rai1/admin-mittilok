import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { EmptyState, ErrorBanner, ListToolbar, LoadingState, PageHeader, Pagination } from "../../components/Layout";
import { resultRange, DEFAULT_PAGE_SIZE } from "../../lib/listPaging";
import {
  api,
  formatMoney,
  getErrorMessage,
  mediaUrl,
  PRODUCT_STATUS,
  statusClass,
  type Category,
  type PagedResult,
  type PartnerNursery,
  type ProductDetail,
  type ProductListItem,
} from "../../lib/api";
import { toast } from "../../lib/toast";
import { usePartnerScope } from "../../lib/partnerScope";
import { CommissionCallout } from "../../components/CommissionCallout";

export function ProductsPage() {
  const navigate = useNavigate();
  const scope = usePartnerScope();
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState<number | "">("");
  const [subCategoryId, setSubCategoryId] = useState<number | "">("");
  const [status, setStatus] = useState("");
  const [stock, setStock] = useState("");
  const [nurseryId, setNurseryId] = useState<number | "">("");
  const [nurseryPin, setNurseryPin] = useState("");
  const [nurseries, setNurseries] = useState<PartnerNursery[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [roots, setRoots] = useState<Category[]>([]);
  const [subs, setSubs] = useState<Category[]>([]);
  const [data, setData] = useState<PagedResult<ProductListItem> | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [commissionPercent, setCommissionPercent] = useState(0);

  useEffect(() => {
    void api<Category[]>("/categories?rootsOnly=true&type=0&activeOnly=true")
      .then(setRoots)
      .catch(() => setRoots([]));
  }, []);

  useEffect(() => {
    if (scope.partner) return;
    void api<PartnerNursery[]>("/admin/partners")
      .then(setNurseries)
      .catch(() => setNurseries([]));
  }, [scope.partner]);

  useEffect(() => {
    if (!categoryId) {
      setSubs([]);
      setSubCategoryId("");
      return;
    }
    void api<Category[]>(`/categories?parentId=${categoryId}&activeOnly=true`)
      .then(setSubs)
      .catch(() => setSubs([]));
    setSubCategoryId("");
  }, [categoryId]);

  async function load(nextPage = page) {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        pageSize: String(pageSize),
        includeDrafts: "true",
      });
      if (query.trim()) params.set("query", query.trim());
      if (categoryId) params.set("categoryId", String(categoryId));
      if (subCategoryId) params.set("subCategoryId", String(subCategoryId));
      if (status) params.set("status", status);
      if (stock) params.set("stock", stock);
      if (!scope.partner) params.set("includeAllSellers", "true");
      if (!scope.partner && nurseryId !== "") params.set("partnerNurseryId", String(nurseryId));
      if (!scope.partner && nurseryPin.trim().length >= 6) params.set("nurseryPincode", nurseryPin.trim());
      setData(await api<PagedResult<ProductListItem>>(`${scope.productsListApi}?${params}`));
    } catch (caught) {
      const message = getErrorMessage(caught, "Unable to load products");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(page);
  }, [page, pageSize]);

  useEffect(() => {
    if (!scope.partner) return;
    void api<{ percent: number }>("/partner/commission")
      .then((row) => setCommissionPercent(Number(row.percent) || 0))
      .catch(() => setCommissionPercent(0));
  }, [scope.partner]);

  function applyFilters() {
    setPage(1);
    void load(1);
  }

  async function duplicate(id: number) {
    setBusyId(id);
    setError("");
    try {
      const copy = await api<ProductDetail>(`${scope.productsApi}/${id}/duplicate`, { method: "POST" });
      toast.success("Product duplicated.");
      navigate(scope.productEditPath(copy.id));
    } catch (caught) {
      const message = getErrorMessage(caught, "Unable to duplicate product");
      setError(message);
      toast.error(message);
    } finally {
      setBusyId(null);
    }
  }

  async function toggleStatus(item: ProductListItem) {
    setBusyId(item.id);
    setError("");
    try {
      const detail = await api<ProductDetail>(`/products/${item.id}`);
      const nextStatus =
        item.status === "Active" || item.status === "OutOfStock"
          ? PRODUCT_STATUS.Inactive
          : PRODUCT_STATUS.Active;
      await api(`${scope.productsApi}/${item.id}`, {
        method: "PUT",
        body: {
          sku: detail.sku,
          name: detail.name,
          slug: detail.slug,
          categoryId: detail.categoryId,
          subCategoryId: detail.subCategoryId ?? null,
          brand: detail.brand ?? "",
          shortDescription: detail.shortDescription ?? "",
          fullDescription: detail.fullDescription ?? "",
          thumbnail: detail.thumbnail ?? "",
          price: detail.price,
          mrp: detail.mrp,
          discountPercent: detail.discountPercent,
          sellingPrice: detail.sellingPrice,
          taxPercent: detail.taxPercent,
          stockQuantity: detail.stockQuantity,
          lowStockThreshold: detail.lowStockThreshold ?? 5,
          unit: detail.unit ?? "pcs",
          isFeatured: detail.isFeatured,
          isBestSeller: detail.isBestSeller,
          isNewArrival: detail.isNewArrival,
          isOrganic: detail.isOrganic,
          careInstructions: detail.careInstructions ?? "",
          plantHeight: detail.plantHeight ?? "",
          potSize: detail.potSize ?? "",
          sunlightRequirement: detail.sunlightRequirement ?? "",
          waterRequirement: detail.waterRequirement ?? "",
          soilType: detail.soilType ?? "",
          deliveryInfo: detail.deliveryInfo ?? "",
          isReturnEligible: detail.isReturnEligible,
          metaTitle: detail.metaTitle ?? "",
          metaDescription: detail.metaDescription ?? "",
          status: nextStatus,
          images: detail.images ?? [],
          variants: detail.variants ?? [],
          highlights: detail.highlights ?? [],
        },
      });
      await load(page);
      toast.success(nextStatus === PRODUCT_STATUS.Inactive ? "Product disabled." : "Product enabled.");
    } catch (caught) {
      const message = getErrorMessage(caught, "Unable to update product status");
      setError(message);
      toast.error(message);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id: number) {
    if (!window.confirm("Delete this product?")) return;
    setBusyId(id);
    try {
      await api(`${scope.productsApi}/${id}`, { method: "DELETE" });
      toast.success("Product deleted.");
      await load(page);
    } catch (caught) {
      const message = getErrorMessage(caught, "Unable to delete product");
      setError(message);
      toast.error(message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader
        title={scope.partner ? "My products" : "Products"}
        subtitle={scope.partner ? "Listings for your nursery only." : "Catalog items including drafts and partner listings."}
        actions={
          <Link className="primary-button" to={scope.productNewPath}>
            + New product
          </Link>
        }
      />
      <ListToolbar
        query={query}
        onQueryChange={setQuery}
        placeholder="Search products…"
        filters={
          <>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">All categories</option>
              {roots.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              value={subCategoryId}
              onChange={(e) => setSubCategoryId(e.target.value ? Number(e.target.value) : "")}
              disabled={!categoryId}
            >
              <option value="">All subcategories</option>
              {subs.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              <option value="Draft">Draft</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="OutOfStock">Out of stock</option>
            </select>
            <select value={stock} onChange={(e) => setStock(e.target.value)}>
              <option value="">All stock</option>
              <option value="instock">In stock</option>
              <option value="lowstock">Low stock</option>
              <option value="outofstock">Out of stock</option>
            </select>
            {!scope.partner && (
              <>
                <select value={nurseryId} onChange={(e) => setNurseryId(e.target.value ? Number(e.target.value) : "")}>
                  <option value="">All sellers</option>
                  <option value={0}>MittiLok</option>
                  {nurseries.map((n) => (
                    <option key={n.id} value={n.id}>{n.businessName}</option>
                  ))}
                </select>
                <input
                  className="filter-input pin-filter"
                  placeholder="Nursery PIN"
                  value={nurseryPin}
                  onChange={(e) => setNurseryPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
              </>
            )}
          </>
        }
        onApply={applyFilters}
        onClear={() => {
          setQuery("");
          setCategoryId("");
          setSubCategoryId("");
          setStatus("");
          setStock("");
          setNurseryId("");
          setNurseryPin("");
          setPage(1);
          void load(1);
        }}
        resultLabel={data ? resultRange(data.page, data.pageSize, data.totalCount) : undefined}
      />
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingState />
      ) : (
        <section className="panel data-table">
          <div className="table-head cols-8">
            <span>Image</span>
            <span>Name</span>
            <span>Seller</span>
            <span>Category</span>
            <span>Price</span>
            <span>Stock</span>
            <span>Status</span>
            <span>Actions</span>
          </div>
          {(data?.items ?? []).map((item) => (
            <div className="table-row cols-8" key={item.id}>
              <div className="thumb-cell">
                {item.thumbnail ? (
                  <img src={mediaUrl(item.thumbnail)} alt="" />
                ) : (
                  <span className="thumb-placeholder">—</span>
                )}
              </div>
              <div>
                <strong>{item.name}</strong>
                <small>{item.sku}</small>
              </div>
              <span>{item.sellerName ?? (item.partnerNurseryId ? "Partner" : "MittiLok")}</span>
              <span>
                {item.categoryName ?? "—"}
                {item.subCategoryName ? ` / ${item.subCategoryName}` : ""}
              </span>
              <span>
                {formatMoney(item.sellingPrice || item.price)}
                {scope.partner && (
                  <CommissionCallout sellingPrice={item.sellingPrice || item.price} percent={commissionPercent} />
                )}
              </span>
              <div>
                <span className={item.stockQuantity < 12 ? "critical" : ""}>{item.stockQuantity}</span>
                <small>{item.stockStatus ?? "—"}</small>
              </div>
              <span className={statusClass(item.status)}>{item.status}</span>
              <div className="row-actions">
                <Link className="ghost-btn" to={scope.productEditPath(item.id)}>
                  Edit
                </Link>
                {!scope.partner && (
                <button
                  type="button"
                  className="ghost-btn"
                  disabled={busyId === item.id}
                  onClick={() => void duplicate(item.id)}
                >
                  Duplicate
                </button>
                )}
                <button
                  type="button"
                  className="ghost-btn"
                  disabled={busyId === item.id}
                  onClick={() => void toggleStatus(item)}
                >
                  {item.status === "Active" || item.status === "OutOfStock" ? "Disable" : "Enable"}
                </button>
                <button
                  type="button"
                  className="row-action"
                  disabled={busyId === item.id}
                  onClick={() => void remove(item.id)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
          {(data?.items.length ?? 0) === 0 && <EmptyState message="No products found." />}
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
