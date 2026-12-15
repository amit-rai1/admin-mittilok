import { useLocation } from "react-router-dom";

export function usePartnerScope() {
  const { pathname } = useLocation();
  const partner = pathname.startsWith("/partner");
  return {
    partner,
    productsApi: partner ? "/partner/products" : "/admin/products",
    productsListApi: partner ? "/partner/products" : "/products",
    productsListPath: partner ? "/partner/products" : "/products",
    productNewPath: partner ? "/partner/products/new" : "/products/new",
    productEditPath: (id: number) => (partner ? `/partner/products/${id}` : `/products/${id}`),
    ordersApi: partner ? "/partner/orders" : "/admin/orders",
    ordersListPath: partner ? "/partner/orders" : "/orders",
    orderDetailPath: (id: number) => (partner ? `/partner/orders/${id}` : `/orders/${id}`),
  };
}
