import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ErrorBanner, LoadingState, PageHeader } from "../../components/Layout";
import { NumberField } from "../../components/NumberField";
import { ProductDescriptionEditor } from "../../components/ProductDescriptionEditor";
import {
  api,
  getErrorMessage,
  mediaUrl,
  PRODUCT_STATUS,
  resolveStockStatus,
  slugify,
  uploadImage,
  type Category,
  type ProductDetail,
  type ProductForm,
  type ProductHighlight,
  type ProductImage,
} from "../../lib/api";
import { toast } from "../../lib/toast";
import { usePartnerScope } from "../../lib/partnerScope";
import { CommissionCallout } from "../../components/CommissionCallout";

const MIN_IMAGE_EDGE = 800;
const SQUARE_ASPECT_MIN = 0.75;
const SQUARE_ASPECT_MAX = 1.35;

function readImageSize(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    image.src = url;
  });
}

function warnForImageSize(width: number, height: number): string | null {
  const shortSide = Math.min(width, height);
  const aspect = width / height;
  if (shortSide > 0 && shortSide < MIN_IMAGE_EDGE) {
    return "This photo is small and may look blurry on cards. Use 1200×1200 or larger.";
  }
  if (aspect < SQUARE_ASPECT_MIN || aspect > SQUARE_ASPECT_MAX) {
    return "Use a square photo so the full plant fits on cards. Tall or wide shots get cropped.";
  }
  return null;
}

function mergeCategoryOption(list: Category[], currentId: number | null | undefined, fallbackName?: string | null) {
  if (!currentId) return list;
  if (list.some((c) => c.id === currentId)) return list;
  return [
    ...list,
    {
      id: currentId,
      name: fallbackName?.trim() || `Category #${currentId} (inactive)`,
      slug: "",
      type: 0,
      displayOrder: 9999,
      isActive: false,
      parentCategoryId: null,
    } as Category,
  ];
}

const blank: ProductForm = {
  sku: "",
  name: "",
  slug: "",
  categoryId: 0,
  subCategoryId: null,
  brand: "",
  shortDescription: "",
  fullDescription: "",
  thumbnail: "",
  price: 0,
  mrp: 0,
  discountPercent: 0,
  sellingPrice: 0,
  taxPercent: 0,
  stockQuantity: 0,
  lowStockThreshold: 5,
  unit: "pcs",
  isFeatured: false,
  isBestSeller: false,
  isNewArrival: false,
  isOrganic: false,
  careInstructions: "",
  isReturnEligible: true,
  status: PRODUCT_STATUS.Draft,
  images: [],
  variants: [],
  highlights: [],
  sourceProductId: null,
};

function mapDetailToForm(product: ProductDetail): ProductForm {
  return {
    sku: product.sku,
    name: product.name,
    slug: product.slug,
    categoryId: product.categoryId,
    subCategoryId: product.subCategoryId ?? null,
    brand: product.brand ?? "",
    shortDescription: product.shortDescription ?? "",
    fullDescription: product.fullDescription ?? "",
    thumbnail: product.thumbnail ?? "",
    price: product.price,
    mrp: product.mrp,
    discountPercent: product.discountPercent,
    sellingPrice: product.sellingPrice,
    taxPercent: product.taxPercent,
    stockQuantity: product.stockQuantity,
    lowStockThreshold: product.lowStockThreshold ?? 5,
    unit: product.unit ?? "pcs",
    isFeatured: product.isFeatured,
    isBestSeller: product.isBestSeller,
    isNewArrival: product.isNewArrival,
    isOrganic: product.isOrganic,
    careInstructions: product.careInstructions ?? "",
    plantHeight: product.plantHeight ?? "",
    potSize: product.potSize ?? "",
    sunlightRequirement: product.sunlightRequirement ?? "",
    waterRequirement: product.waterRequirement ?? "",
    soilType: product.soilType ?? "",
    deliveryInfo: product.deliveryInfo ?? "",
    isReturnEligible: product.isReturnEligible,
    metaTitle: product.metaTitle ?? "",
    metaDescription: product.metaDescription ?? "",
    status:
      product.status === "Active"
        ? PRODUCT_STATUS.Active
        : product.status === "OutOfStock"
          ? PRODUCT_STATUS.OutOfStock
          : product.status === "Inactive"
            ? PRODUCT_STATUS.Inactive
            : PRODUCT_STATUS.Draft,
    images: (product.images ?? []).map((img, index) => ({
      id: img.id,
      url: img.url,
      alt: img.alt ?? "",
      displayOrder: img.displayOrder ?? index,
      isPrimary: img.isPrimary,
    })),
    variants: (product.variants ?? []).map((v) => ({
      id: v.id,
      name: v.name,
      sku: v.sku,
      price: v.price,
      mrp: v.mrp || v.price,
      stock: v.stock,
      image: v.image ?? "",
    })),
    highlights: (product.highlights ?? []).map((h, index) => ({
      id: h.id,
      text: h.text,
      sortOrder: h.sortOrder ?? index,
    })),
    sourceProductId: product.sourceProductId ?? null,
  };
}

export function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const scope = usePartnerScope();
  const [form, setForm] = useState<ProductForm>(blank);
  const [roots, setRoots] = useState<Category[]>([]);
  const [subs, setSubs] = useState<Category[]>([]);
  const [lockedSubName, setLockedSubName] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imageHint, setImageHint] = useState("");
  const [useVariants, setUseVariants] = useState(false);
  const [seoOpen, setSeoOpen] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const [commissionPercent, setCommissionPercent] = useState(0);

  useEffect(() => {
    if (!scope.partner) return;
    void api<{ percent: number }>("/partner/commission")
      .then((row) => setCommissionPercent(Number(row.percent) || 0))
      .catch(() => setCommissionPercent(0));
  }, [scope.partner]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        let cats = await api<Category[]>("/categories?rootsOnly=true&type=0&activeOnly=true");
        if (cancelled) return;
        if (isEdit && id) {
          const product = await api<ProductDetail>(isEdit && scope.partner ? `${scope.productsApi}/${id}` : `/products/${id}`);
          if (cancelled) return;
          const mapped = mapDetailToForm(product);
          cats = mergeCategoryOption(cats, mapped.categoryId, product.categoryName);
          setRoots(cats);
          setLockedSubName(product.subCategoryName ?? null);
          setForm(mapped);
          setUseVariants((mapped.variants?.length ?? 0) > 0);
          setSlugTouched(true);
        } else {
          setRoots(cats);
          setLockedSubName(null);
          const preferred =
            (scope.partner ? cats.find((c) => /nursery/i.test(c.name)) : undefined) ?? cats[0];
          if (preferred) {
            setForm((prev) => ({ ...prev, categoryId: preferred.id }));
          }
        }
      } catch (caught) {
        if (!cancelled) {
          const message = getErrorMessage(caught, "Unable to load product");
          setError(message);
          toast.error(message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, isEdit]);

  useEffect(() => {
    if (!form.categoryId) {
      setSubs([]);
      return;
    }
    let cancelled = false;
    void api<Category[]>(`/categories?parentId=${form.categoryId}&activeOnly=true`)
      .then((list) => {
        if (cancelled) return;
        setSubs(mergeCategoryOption(list, form.subCategoryId, lockedSubName));
      })
      .catch(() => {
        if (!cancelled) setSubs([]);
      });
    return () => {
      cancelled = true;
    };
  }, [form.categoryId, form.subCategoryId, lockedSubName]);

  const stockStatus = useMemo(
    () => resolveStockStatus(form.stockQuantity, form.lowStockThreshold),
    [form.stockQuantity, form.lowStockThreshold],
  );
  const priceLocked = Boolean(form.sourceProductId);

  function updatePricing(mrp: number, sellingPrice: number) {
    const discount =
      mrp > 0 && sellingPrice > 0 && sellingPrice < mrp
        ? Number((((mrp - sellingPrice) / mrp) * 100).toFixed(2))
        : 0;
    setForm((prev) => ({
      ...prev,
      mrp,
      sellingPrice,
      price: sellingPrice,
      discountPercent: discount,
    }));
  }

  function setImages(next: ProductImage[]) {
    const withOrder = next.map((img, index) => ({ ...img, displayOrder: index }));
    let foundPrimary = false;
    const clean = withOrder.map((img) => {
      const isPrimary = img.isPrimary && !foundPrimary;
      if (isPrimary) foundPrimary = true;
      return { ...img, isPrimary };
    });
    if (!foundPrimary && clean[0]) clean[0].isPrimary = true;
    setForm((prev) => ({
      ...prev,
      images: clean,
      thumbnail: clean.find((i) => i.isPrimary)?.url ?? clean[0]?.url ?? "",
    }));
  }

  async function onUploadImages(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setError("");
    setImageHint("");
    try {
      const selected = Array.from(files);
      const warnings: string[] = [];
      for (const file of selected) {
        const size = await readImageSize(file);
        if (!size) continue;
        const warning = warnForImageSize(size.width, size.height);
        if (warning && !warnings.includes(warning)) warnings.push(warning);
      }
      setImageHint(warnings.join(" "));

      const uploaded: ProductImage[] = [];
      for (const file of selected) {
        const result = await uploadImage(file, "products");
        uploaded.push({
          url: result.path || result.url,
          alt: form.name || file.name,
          displayOrder: (form.images ?? []).length + uploaded.length,
          isPrimary: false,
        });
      }
      setImages([...(form.images ?? []), ...uploaded]);
      toast.success(uploaded.length === 1 ? "Image uploaded." : `${uploaded.length} images uploaded.`);
    } catch (caught) {
      const message = getErrorMessage(caught, "Unable to upload images");
      setError(message);
      toast.error(message);
    } finally {
      setUploading(false);
    }
  }

  function validateForPublish(): string | null {
    if (!form.name.trim()) return "Name is required.";
    if (!form.categoryId) return "Category is required.";
    if (!form.subCategoryId) return "Subcategory is required to publish.";
    if ((form.sellingPrice || 0) <= 0 && (form.price || 0) <= 0) return "Selling price is required to publish.";
    const hasImage =
      Boolean(form.thumbnail?.trim()) || (form.images ?? []).some((img) => Boolean(img.url?.trim()));
    if (!hasImage) return "At least one product image is required to publish.";
    return null;
  }

  async function save(nextStatus: number) {
    if (!form.categoryId) {
      const message = "Category is required.";
      setError(message);
      toast.error(message);
      return;
    }
    if (nextStatus === PRODUCT_STATUS.Active) {
      const issue = validateForPublish();
      if (issue) {
        setError(issue);
        toast.error(issue);
        return;
      }
    }
    setSaving(true);
    setError("");
    try {
      const images = form.images ?? [];
      const payload = {
        ...form,
        sku: form.sku.trim(),
        slug: form.slug || undefined,
        subCategoryId: form.subCategoryId || null,
        status: nextStatus,
        price: form.sellingPrice || form.price,
        thumbnail: form.thumbnail || images.find((i) => i.isPrimary)?.url || images[0]?.url || "",
        images,
        variants: useVariants ? form.variants ?? [] : [],
        highlights: (form.highlights ?? [])
          .filter((h) => h.text.trim())
          .map((h, index) => ({ text: h.text.trim(), sortOrder: h.sortOrder ?? index })),
      };
      if (isEdit && id) {
        await api(`${scope.productsApi}/${id}`, { method: "PUT", body: payload });
        toast.success("Product saved.");
        navigate(scope.productsListPath);
      } else {
        const created = await api<ProductDetail>(scope.productsApi, { method: "POST", body: payload });
        toast.success("Product created.");
        navigate(scope.productEditPath(created.id));
      }
    } catch (caught) {
      const message = getErrorMessage(caught, "Unable to save product");
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState label="Loading product…" />;

  const images = form.images ?? [];
  const highlights = form.highlights ?? [];
  const variants = form.variants ?? [];

  return (
    <>
      <PageHeader
        title={isEdit ? "Edit product" : "New product"}
        subtitle="One scrollable form for catalog essentials."
        actions={
          <Link className="outline-button" to={scope.productsListPath}>
            Back to list
          </Link>
        }
      />
      <ErrorBanner message={error} />

      <div className="product-form-page">
        <section className="panel form-section">
          <h3>1. Basic</h3>
          <div className="form-grid">
            <label>
              Name *
              <input
                value={form.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    name,
                    slug: slugTouched ? prev.slug : slugify(name),
                  }));
                }}
                required
              />
            </label>
            <label>
              Brand
              <input
                value={form.brand ?? ""}
                onChange={(e) => setForm((prev) => ({ ...prev, brand: e.target.value }))}
              />
            </label>
            <label>
              SKU
              <input
                value={form.sku}
                onChange={(e) => setForm((prev) => ({ ...prev, sku: e.target.value }))}
                placeholder="Auto-generated if blank"
              />
            </label>
            <label>
              Status
              <select
                value={form.status}
                onChange={(e) => setForm((prev) => ({ ...prev, status: Number(e.target.value) }))}
              >
                <option value={PRODUCT_STATUS.Draft}>Draft</option>
                <option value={PRODUCT_STATUS.Active}>Active</option>
                <option value={PRODUCT_STATUS.Inactive}>Inactive</option>
              </select>
            </label>
          </div>
        </section>

        <section className="panel form-section">
          <h3>2. Category</h3>
          <div className="form-grid">
            <label>
              Category *
              <select
                value={form.categoryId}
                onChange={(e) => {
                  setLockedSubName(null);
                  setForm((prev) => ({
                    ...prev,
                    categoryId: Number(e.target.value),
                    subCategoryId: null,
                  }));
                }}
                required
              >
                <option value={0} disabled>
                  Select category
                </option>
                {roots.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Subcategory *
              <select
                value={form.subCategoryId ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    subCategoryId: e.target.value ? Number(e.target.value) : null,
                  }))
                }
              >
                <option value="">Select subcategory</option>
                {subs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section className="panel form-section">
          <h3>3. Images</h3>
          <label>
            Upload images
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/*"
              multiple
              disabled={uploading}
              onChange={(e) => void onUploadImages(e.target.files)}
            />
          </label>
          <p className="muted" style={{ margin: 0 }}>
            Use a square photo, 1200×1200 px or larger (JPG, PNG, or WebP). Max 5 MB. Keep the plant in the
            center; very tall or wide phone shots get cropped on cards.
          </p>
          {imageHint && <div className="alert">{imageHint}</div>}
          {uploading && <p className="muted">Uploading…</p>}
          <div className="image-gallery">
            {images.map((img, index) => (
              <div key={`${img.url}-${index}`} className={`gallery-item${img.isPrimary ? " primary" : ""}`}>
                <img src={mediaUrl(img.url)} alt={img.alt ?? ""} />
                <div className="gallery-actions">
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() =>
                      setImages(images.map((item, i) => ({ ...item, isPrimary: i === index })))
                    }
                  >
                    {img.isPrimary ? "Primary" : "Set primary"}
                  </button>
                  <button
                    type="button"
                    className="ghost-btn"
                    disabled={index === 0}
                    onClick={() => {
                      const next = [...images];
                      [next[index - 1], next[index]] = [next[index], next[index - 1]];
                      setImages(next);
                    }}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="ghost-btn"
                    disabled={index === images.length - 1}
                    onClick={() => {
                      const next = [...images];
                      [next[index + 1], next[index]] = [next[index], next[index + 1]];
                      setImages(next);
                    }}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="row-action"
                    onClick={() => setImages(images.filter((_, i) => i !== index))}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel form-section">
          <h3>4. Pricing</h3>
          {priceLocked ? (
            <p>
              <small>MittiLok catalog price is locked on copies. Stock and other details stay editable.</small>
            </p>
          ) : null}
          <div className="form-grid">
            <label>
              MRP
              <NumberField
                min={0}
                value={form.mrp}
                disabled={priceLocked}
                onChange={(n) => updatePricing(n ?? 0, form.sellingPrice)}
              />
            </label>
            <label>
              Selling price
              <NumberField
                min={0}
                value={form.sellingPrice}
                disabled={priceLocked}
                onChange={(n) => updatePricing(form.mrp, n ?? 0)}
              />
            </label>
            <label>
              Discount %
              <input value={form.discountPercent} readOnly />
            </label>
            <label>
              Tax %
              <NumberField
                min={0}
                value={form.taxPercent}
                onChange={(n) => setForm((prev) => ({ ...prev, taxPercent: n ?? 0 }))}
              />
            </label>
          </div>
          {scope.partner && (
            <CommissionCallout sellingPrice={form.sellingPrice || form.price} percent={commissionPercent} />
          )}
        </section>

        <section className="panel form-section">
          <h3>5. Inventory</h3>
          <div className="form-grid">
            <label>
              Stock
              <NumberField
                min={0}
                allowDecimal={false}
                value={form.stockQuantity}
                onChange={(n) => setForm((prev) => ({ ...prev, stockQuantity: n ?? 0 }))}
              />
            </label>
            <label>
              Low stock alert
              <NumberField
                min={0}
                allowDecimal={false}
                value={form.lowStockThreshold}
                onChange={(n) => setForm((prev) => ({ ...prev, lowStockThreshold: n ?? 0 }))}
              />
            </label>
            <div>
              <p className="kicker">Stock status</p>
              <span className={stockStatus.includes("Out") ? "badge badge-danger" : stockStatus.includes("Low") ? "badge badge-warn" : "badge badge-success"}>
                {stockStatus}
              </span>
            </div>
          </div>
        </section>

        <section className="panel form-section">
          <div className="section-head-row">
            <h3>6. Variants</h3>
            <label className="check-row">
              <input
                type="checkbox"
                checked={useVariants}
                onChange={(e) => {
                  setUseVariants(e.target.checked);
                  if (!e.target.checked) setForm((prev) => ({ ...prev, variants: [] }));
                }}
              />
              Enable variants
            </label>
          </div>
          {useVariants && (
            <div className="variant-list">
              {variants.map((variant, index) => (
                <div className="variant-row" key={index}>
                  <input
                    placeholder="Name"
                    value={variant.name}
                    onChange={(e) => {
                      const next = [...variants];
                      next[index] = { ...variant, name: e.target.value };
                      setForm((prev) => ({ ...prev, variants: next }));
                    }}
                  />
                  <input
                    placeholder="SKU"
                    value={variant.sku}
                    onChange={(e) => {
                      const next = [...variants];
                      next[index] = { ...variant, sku: e.target.value };
                      setForm((prev) => ({ ...prev, variants: next }));
                    }}
                  />
                  <NumberField
                    placeholder="Price"
                    value={variant.price}
                    disabled={priceLocked}
                    onChange={(n) => {
                      const next = [...variants];
                      const price = n ?? 0;
                      next[index] = { ...variant, price, mrp: variant.mrp || price };
                      setForm((prev) => ({ ...prev, variants: next }));
                    }}
                  />
                  <NumberField
                    placeholder="Stock"
                    allowDecimal={false}
                    value={variant.stock}
                    onChange={(n) => {
                      const next = [...variants];
                      next[index] = { ...variant, stock: n ?? 0 };
                      setForm((prev) => ({ ...prev, variants: next }));
                    }}
                  />
                  <input
                    placeholder="Image URL"
                    value={variant.image ?? ""}
                    onChange={(e) => {
                      const next = [...variants];
                      next[index] = { ...variant, image: e.target.value };
                      setForm((prev) => ({ ...prev, variants: next }));
                    }}
                  />
                  <button
                    type="button"
                    className="row-action"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        variants: variants.filter((_, i) => i !== index),
                      }))
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="outline-button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    variants: [
                      ...(prev.variants ?? []),
                      { name: "", sku: "", price: form.sellingPrice || 0, mrp: form.mrp || 0, stock: 0, image: "" },
                    ],
                  }))
                }
              >
                + Add variant
              </button>
            </div>
          )}
        </section>

        <section className="panel form-section">
          <h3>7. Description & highlights</h3>
          <label className="product-desc-label">
            Description
            <ProductDescriptionEditor
              value={form.fullDescription ?? ""}
              onChange={(html) => setForm((prev) => ({ ...prev, fullDescription: html }))}
            />
          </label>
          <div className="highlight-list">
            <p className="kicker">Highlights</p>
            {highlights.map((item, index) => (
              <div className="highlight-row" key={index}>
                <input
                  value={item.text}
                  onChange={(e) => {
                    const next: ProductHighlight[] = [...highlights];
                    next[index] = { ...item, text: e.target.value, sortOrder: index };
                    setForm((prev) => ({ ...prev, highlights: next }));
                  }}
                  placeholder="Highlight line"
                />
                <button
                  type="button"
                  className="row-action"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      highlights: highlights.filter((_, i) => i !== index),
                    }))
                  }
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              className="outline-button"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  highlights: [...(prev.highlights ?? []), { text: "", sortOrder: highlights.length }],
                }))
              }
            >
              + Add highlight
            </button>
          </div>
        </section>

        <section className="panel form-section">
          <button type="button" className="section-toggle" onClick={() => setSeoOpen((v) => !v)}>
            8. SEO {seoOpen ? "▾" : "▸"}
          </button>
          {seoOpen && (
            <div className="form-grid" style={{ marginTop: 12 }}>
              <label>
                Slug
                <input
                  value={form.slug ?? ""}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setForm((prev) => ({ ...prev, slug: e.target.value }));
                  }}
                />
              </label>
              <label>
                Meta title
                <input
                  value={form.metaTitle ?? ""}
                  onChange={(e) => setForm((prev) => ({ ...prev, metaTitle: e.target.value }))}
                />
              </label>
              <label className="span-2">
                Meta description
                <textarea
                  rows={3}
                  value={form.metaDescription ?? ""}
                  onChange={(e) => setForm((prev) => ({ ...prev, metaDescription: e.target.value }))}
                />
              </label>
            </div>
          )}
        </section>

        <div className="form-actions sticky-actions">
          <button
            type="button"
            className="outline-button"
            disabled={saving || uploading}
            onClick={() => void save(PRODUCT_STATUS.Draft)}
          >
            {saving ? "Saving…" : "Save as Draft"}
          </button>
          <button
            type="button"
            className="primary-button"
            disabled={saving || uploading}
            onClick={() => void save(PRODUCT_STATUS.Active)}
          >
            {saving ? "Saving…" : "Save & Publish"}
          </button>
        </div>
      </div>
    </>
  );
}
