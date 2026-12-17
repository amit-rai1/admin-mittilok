import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Boxes, IndianRupee, Package, ShoppingBag, Store } from "lucide-react";
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from "../../components/Layout";
import { SalesChart } from "../../components/SalesChart";
import {
  api,
  formatDateIst,
  formatMoney,
  ORDER_STATUS,
  statusClass,
  type PartnerDashboard,
} from "../../lib/api";

export function PartnerDashboardPage() {
  const [data, setData] = useState<PartnerDashboard | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api<PartnerDashboard>("/partner/dashboard")
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((caught) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Unable to load dashboard");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <LoadingState label="Loading dashboard…" />;

  const cards = data
    ? [
        {
          label: "Products",
          value: data.totalProducts,
          hint: `${data.activeProducts} live listings`,
          icon: Package,
          tone: "mint",
        },
        {
          label: "Low stock",
          value: data.lowStockProducts,
          hint: "At or below threshold",
          icon: Boxes,
          tone: "coral",
        },
        {
          label: "Orders",
          value: data.totalOrders,
          hint: `${data.pendingOrders} pending`,
          icon: ShoppingBag,
          tone: "blue",
        },
        {
          label: "Revenue today",
          value: formatMoney(data.revenueToday),
          hint: `${formatMoney(data.revenueMonth)} this month`,
          icon: IndianRupee,
          tone: "yellow",
        },
      ]
    : [];

  return (
    <>
      <PageHeader
        title={data?.businessName || "Dashboard"}
        subtitle={
          data?.pincode
            ? `Shoppers with PIN ${data.pincode} (${data.city || "your city"}) see your catalog when they log in.`
            : "Your nursery orders, stock, and listings."
        }
      />
      <ErrorBanner message={error} />

      <section className="stat-grid">
        {cards.map(({ label, value, hint, icon: Icon, tone }) => (
          <article className="stat-card" key={label}>
            <div className={`stat-icon ${tone}`}>
              <Icon size={18} />
            </div>
            <p>{label}</p>
            <strong>{value}</strong>
            <small>{hint}</small>
          </article>
        ))}
      </section>

      {data && data.days.length > 0 && (
        <section className="panel" style={{ marginBottom: 12 }}>
          <div className="panel-heading">
            <div>
              <p className="kicker">Sales</p>
              <h3>Last 30 days</h3>
            </div>
          </div>
          <SalesChart days={data.days} />
        </section>
      )}

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="kicker">Orders</p>
              <h3>Recent orders</h3>
            </div>
            <Link className="text-button" to="/partner/orders">
              View all →
            </Link>
          </div>
          {!data?.recentOrders.length ? (
            <EmptyState message="No orders yet. When a shopper buys from your PIN catalog, it will show here." />
          ) : (
            <div className="stack-list">
              {data.recentOrders.map((order) => (
                <Link className="stack-row" key={order.id} to={`/partner/orders/${order.id}`}>
                  <div>
                    <strong>{order.orderNumber}</strong>
                    <small>{formatDateIst(order.createdAt)}</small>
                  </div>
                  <span>{formatMoney(order.grandTotal)}</span>
                  <span className={statusClass(ORDER_STATUS[order.orderStatus] ?? "Unknown")}>
                    {ORDER_STATUS[order.orderStatus] ?? order.orderStatus}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="kicker">Inventory</p>
              <h3>Low stock</h3>
            </div>
            <Link className="text-button" to="/partner/products">
              Catalog →
            </Link>
          </div>
          {!data?.lowStock.length ? (
            <EmptyState message="No low-stock SKUs. Add products from MittiLok or create your own." />
          ) : (
            <div className="stack-list">
              {data.lowStock.map((item) => (
                <Link className="stack-row" key={item.productId} to={`/partner/products/${item.productId}`}>
                  <div>
                    <strong>{item.name}</strong>
                    <small>{item.sku}</small>
                  </div>
                  <span className="critical">{item.stockQuantity} left</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="panel activity">
        <div className="panel-heading">
          <div>
            <p className="kicker">Shortcuts</p>
            <h3>Grow your catalog</h3>
          </div>
        </div>
        <div className="activity-list">
          <div>
            <span className="activity-icon mint">
              <Package size={16} />
            </span>
            <p>
              <strong>Add from MittiLok</strong>
              <small>Copy a live SKU at the MittiLok price; set your own stock</small>
            </p>
            <Link to="/partner/adopt">Open</Link>
          </div>
          <div>
            <span className="activity-icon yellow">
              <ShoppingBag size={16} />
            </span>
            <p>
              <strong>Add a new product</strong>
              <small>Create a listing that only your nursery sells</small>
            </p>
            <Link to="/partner/products/new">Create</Link>
          </div>
          <div>
            <span className="activity-icon blue">
              <Store size={16} />
            </span>
            <p>
              <strong>Nursery profile</strong>
              <small>Name, PIN, and contact shoppers see you by</small>
            </p>
            <Link to="/partner/nursery">Edit</Link>
          </div>
        </div>
      </section>
    </>
  );
}
