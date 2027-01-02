import { brandLabel } from "../../brand";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  CreditCard,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  XCircle,
} from "lucide-react";

import QuickMartHeader from "../../components/layout/QuickMartHeader";
import { useAuth } from "../../context/useAuth";
import {
  getOrderDetails,
  getOrderStatus,
  retryOrderPayment,
} from "../../services/orderService";

import "../../styles/order-details.css";

const STATUS_REFRESH_INTERVAL = 10000;

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);

const formatDate = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

const normalizeStatus = (value) =>
  String(value || "PENDING")
    .trim()
    .toUpperCase();

const getErrorMessage = (error, fallback) =>
  error.response?.data?.message ||
  error.response?.data?.error ||
  error.message ||
  fallback;

const getPaymentStatusClass = (status) => {
  switch (normalizeStatus(status)) {
    case "SUCCESS":
      return "success";
    case "FAILED":
      return "danger";
    default:
      return "pending";
  }
};

const getOrderStatusLabel = (status) => {
  switch (normalizeStatus(status)) {
    case "CONFIRMED":
      return "Confirmed";
    case "PROCESSING":
      return "Processing";
    case "READY_FOR_PICKUP":
      return "Ready for dispatch";
    case "SHIPPED":
      return "Shipped";
    case "OUT_FOR_DELIVERY":
      return "Out for delivery";
    case "DELIVERED":
      return "Delivered";
    case "CANCELLED":
      return "Cancelled";
    default:
      return "Pending";
  }
};

const getTrackingSteps = (status) => {
  const normalized = normalizeStatus(status);

  const steps = [
    {
      key: "PLACED",
      title: "Order placed",
      description: "We have received your order.",
      icon: ShoppingBag,
    },
    {
      key: "CONFIRMED",
      title: "Order confirmed",
      description: "Your order has been confirmed.",
      icon: CheckCircle2,
    },
    {
      key: "OUT_FOR_DELIVERY",
      title: "Out for delivery",
      description: "Your order is on its way.",
      icon: Truck,
    },
    {
      key: "DELIVERED",
      title: "Delivered",
      description: "Your order has been delivered.",
      icon: Package,
    },
  ];

  let completedIndex = 0;

  if (
    [
      "CONFIRMED",
      "PROCESSING",
      "READY_FOR_PICKUP",
      "SHIPPED",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
    ].includes(normalized)
  ) {
    completedIndex = 1;
  }

  if (["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"].includes(normalized)) {
    completedIndex = 2;
  }

  if (normalized === "DELIVERED") {
    completedIndex = 3;
  }

  if (normalized === "CANCELLED") {
    return {
      cancelled: true,
      steps,
      completedIndex: -1,
    };
  }

  return {
    cancelled: false,
    steps,
    completedIndex,
  };
};

const formatAddress = (order) => {
  const landmark = String(order.deliveryLandmark || "")
    .trim()
    .replace(/^near\s+/i, "");

  return [
    [order.deliveryHouseFlat, order.deliveryStreetArea]
      .filter(Boolean)
      .join(", "),
    [order.deliveryCity, order.deliveryState].filter(Boolean).join(", "),
    order.deliveryPincode ? `PIN ${order.deliveryPincode}` : "",
    landmark ? `Near ${landmark}` : "",
  ]
    .filter(Boolean)
    .join(", ");
};

function OrderDetails() {
  const { orderId } = useParams();
  const navigate = useNavigate();

  const { user, loading: authLoading } = useAuth();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [retrying, setRetrying] = useState(false);

  const loadOrder = useCallback(
    async (showLoader = false) => {
      if (!orderId || !/^\d+$/.test(orderId)) {
        setError("Invalid order number.");
        setLoading(false);
        return;
      }

      if (showLoader) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      try {
        const response = await getOrderDetails(orderId);

        setOrder(response);

        // Fetch the latest payment and order status independently.
        try {
          const latestStatus = await getOrderStatus(orderId);

          setOrder((current) =>
            current
              ? {
                  ...current,
                  ...latestStatus,
                }
              : current,
          );
        } catch (statusError) {
          console.warn("Unable to refresh latest order status:", statusError);
        }
      } catch (requestError) {
        setError(
          getErrorMessage(requestError, "Unable to load order details."),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [orderId],
  );

  useEffect(() => {
    if (
      authLoading ||
      !user ||
      String(user.role).toUpperCase() !== "CUSTOMER"
    ) {
      return undefined;
    }

    // Defer the initial request outside the synchronous effect execution.
    const timeoutId = window.setTimeout(() => {
      void loadOrder(true);
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [authLoading, user, loadOrder]);

  // Automatically refresh the latest status while the page is open.
  useEffect(() => {
    if (!order || !orderId) return undefined;

    const intervalId = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;

      try {
        const latestStatus = await getOrderStatus(orderId);

        setOrder((current) =>
          current
            ? {
                ...current,
                ...latestStatus,
              }
            : current,
        );
      } catch (statusError) {
        console.warn("Background order status refresh failed:", statusError);
      }
    }, STATUS_REFRESH_INTERVAL);

    return () => window.clearInterval(intervalId);
  }, [order, orderId]);

  const handleRetryPayment = async () => {
    if (!order || retrying) return;

    setRetrying(true);
    setNotice(null);

    try {
      const result = await retryOrderPayment(orderId);

      setOrder((current) => ({
        ...current,
        ...result,
      }));

      const paymentStatus = normalizeStatus(result?.paymentStatus);

      if (paymentStatus === "SUCCESS") {
        setNotice({
          type: "success",
          message:
            "Payment succeeded. Your order will be updated after inventory processing.",
        });
      } else if (paymentStatus === "FAILED") {
        setNotice({
          type: "error",
          message:
            "Payment failed. Please check the order status before retrying.",
        });
      } else {
        setNotice({
          type: "pending",
          message: "Payment is still pending. Please check again shortly.",
        });
      }

      await loadOrder(false);
    } catch (requestError) {
      setNotice({
        type: "error",
        message: getErrorMessage(
          requestError,
          "Unable to retry payment. Please try again later.",
        ),
      });
    } finally {
      setRetrying(false);
    }
  };

  if (authLoading) {
    return (
      <>
        <QuickMartHeader />
        <main className="qm-order-details-page">
          <div className="qm-order-details-container">
            <div className="qm-order-details-loading" role="status">
              <span className="qm-order-details-spinner" />
              <p>Checking your account...</p>
            </div>
          </div>
        </main>
      </>
    );
  }

  if (!user || String(user.role).toUpperCase() !== "CUSTOMER") {
    return (
      <>
        <QuickMartHeader />
        <main className="qm-order-details-page">
          <div className="qm-order-details-container">
            <section className="qm-order-details-empty">
              <ShoppingBag size={42} />
              <h1>Sign in to view this order</h1>
              <p>Your order details are available after customer sign-in.</p>
              <Link to="/login" className="qm-order-primary-button">
                Sign in
              </Link>
            </section>
          </div>
        </main>
      </>
    );
  }

  if (loading) {
    return (
      <>
        <QuickMartHeader />
        <main className="qm-order-details-page">
          <div className="qm-order-details-container">
            <div className="qm-order-details-loading" role="status">
              <span className="qm-order-details-spinner" />
              <p>Loading order details...</p>
            </div>
          </div>
        </main>
      </>
    );
  }

  if (error && !order) {
    return (
      <>
        <QuickMartHeader />
        <main className="qm-order-details-page">
          <div className="qm-order-details-container">
            <Link to="/orders" className="qm-order-back-link">
              <ArrowLeft size={17} />
              Back to My Orders
            </Link>

            <section className="qm-order-details-empty">
              <AlertCircle size={42} />
              <h1>Unable to open this order</h1>
              <p>{error}</p>
              <button
                type="button"
                className="qm-order-primary-button"
                onClick={() => void loadOrder(true)}
              >
                Try again
              </button>
            </section>
          </div>
        </main>
      </>
    );
  }

  if (!order) return null;

  const orderStatus = normalizeStatus(order.orderStatus);
  const paymentStatus = normalizeStatus(order.paymentStatus);

  const tracking = getTrackingSteps(orderStatus);

  const items = Array.isArray(order.items) ? order.items : [];

  const canRetryPayment =
    (paymentStatus === "PENDING" && orderStatus === "PENDING") ||
    (paymentStatus === "FAILED" && orderStatus === "CANCELLED");

  const address = formatAddress(order);

  return (
    <>
      <QuickMartHeader />

      <main className="qm-order-details-page">
        <div className="qm-order-details-container">
          <Link to="/orders" className="qm-order-back-link">
            <ArrowLeft size={17} />
            Back to My Orders
          </Link>

          <header className="qm-order-details-header">
            <div>
              <p className="qm-order-eyebrow">VILLAGEBASKET ACCOUNT</p>
              <h1>Track Your Order</h1>
              <p>
                Order #{order.orderId} · {formatDate(order.orderDate)}
              </p>
            </div>

            <button
              type="button"
              className="qm-order-refresh-button"
              onClick={() => void loadOrder(false)}
              disabled={refreshing || retrying}
            >
              <RefreshCw
                size={16}
                className={refreshing ? "qm-order-spinning" : ""}
              />
              Refresh
            </button>
          </header>

          {error && (
            <div className="qm-order-notice error" role="alert">
              <AlertCircle size={19} />
              {error}
            </div>
          )}

          {notice && (
            <div className={`qm-order-notice ${notice.type}`} role="status">
              {notice.type === "success" ? (
                <CheckCircle2 size={19} />
              ) : notice.type === "pending" ? (
                <Clock3 size={19} />
              ) : (
                <AlertCircle size={19} />
              )}

              <span>{notice.message}</span>

              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notification"
              >
                ×
              </button>
            </div>
          )}

          <section className="qm-order-status-banner">
            <div className="qm-order-status-icon">
              {orderStatus === "CANCELLED" ? (
                <XCircle size={27} />
              ) : orderStatus === "DELIVERED" ? (
                <CheckCircle2 size={27} />
              ) : (
                <Package size={27} />
              )}
            </div>

            <div>
              <span>Order status</span>
              <strong>{getOrderStatusLabel(orderStatus)}</strong>
            </div>

            <div className="qm-order-status-banner-payment">
              <span>Payment status</span>
              <strong className={getPaymentStatusClass(paymentStatus)}>
                {paymentStatus}
              </strong>
            </div>
          </section>

          <div className="qm-order-details-layout">
            <div className="qm-order-details-main">
              <section className="qm-order-panel qm-order-tracking-panel">
                <div className="qm-order-panel-heading">
                  <div>
                    <p className="qm-order-eyebrow">LIVE UPDATES</p>
                    <h2>Track your order</h2>
                  </div>
                  <Truck size={23} />
                </div>

                {tracking.cancelled ? (
                  <div className="qm-order-cancelled-message">
                    <XCircle size={25} />
                    <div>
                      <strong>This order was cancelled</strong>
                      <p>
                        The order will not proceed to delivery. Check the
                        payment status below for the latest payment information.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="qm-order-timeline">
                    {tracking.steps.map((step, index) => {
                      const StepIcon = step.icon;
                      const completed = index <= tracking.completedIndex;

                      const current = index === tracking.completedIndex;

                      return (
                        <div
                          className={`qm-order-timeline-step ${
                            completed ? "completed" : ""
                          } ${current ? "current" : ""}`}
                          key={step.key}
                        >
                          <div className="qm-order-timeline-marker">
                            <StepIcon size={17} />
                          </div>

                          <div className="qm-order-timeline-content">
                            <strong>{step.title}</strong>
                            <span>{step.description}</span>

                            {current && <small>Current order stage</small>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <p className="qm-order-auto-refresh">
                  <RefreshCw size={13} />
                  Order status refreshes automatically.
                </p>
              </section>

              <section className="qm-order-panel">
                <div className="qm-order-panel-heading">
                  <div>
                    <p className="qm-order-eyebrow">YOUR PURCHASE</p>
                    <h2>Ordered items ({items.length})</h2>
                  </div>
                  <ShoppingBag size={22} />
                </div>

                <div className="qm-order-detail-items">
                  {items.map((item, index) => (
                    <article
                      className="qm-order-detail-item"
                      key={item.itemId ?? `${item.productId}-${index}`}
                    >
                      <div className="qm-order-detail-product-icon">
                        <Package size={23} />
                      </div>

                      <div className="qm-order-detail-product-info">
                        <strong>
                          {brandLabel(item.productName) ||
                            `Product #${item.productId}`}
                        </strong>
                        <span>
                          {item.unitSnapshot || "Item"} · Qty {item.quantity}
                        </span>

                        {item.skuSnapshot && (
                          <small>SKU: {item.skuSnapshot}</small>
                        )}
                      </div>

                      <div className="qm-order-detail-product-price">
                        <strong>{formatCurrency(item.subtotal)}</strong>
                        <span>{formatCurrency(item.unitPrice)} each</span>
                      </div>
                    </article>
                  ))}

                  {items.length === 0 && (
                    <p className="qm-order-muted">
                      Item details are not available.
                    </p>
                  )}
                </div>
              </section>

              <section className="qm-order-panel">
                <div className="qm-order-panel-heading">
                  <div>
                    <p className="qm-order-eyebrow">DELIVERY INFORMATION</p>
                    <h2>Delivery address</h2>
                  </div>
                  <MapPin size={22} />
                </div>

                <div className="qm-order-address-card">
                  <div className="qm-order-address-icon">
                    <MapPin size={20} />
                  </div>

                  <div>
                    <strong>
                      {order.deliveryRecipientName || "Delivery recipient"}
                    </strong>

                    {order.deliveryAddressLabel && (
                      <span className="qm-order-address-label">
                        {order.deliveryAddressLabel}
                      </span>
                    )}

                    {order.deliveryMobile && (
                      <span>{order.deliveryMobile}</span>
                    )}

                    <p>{address || "Delivery address details unavailable."}</p>
                  </div>
                </div>

                {order.storeNameSnapshot && (
                  <div className="qm-order-store-info">
                    <Store size={18} />
                    <span>
                      Fulfilled by{" "}
                      <strong>{brandLabel(order.storeNameSnapshot)}</strong>
                    </span>
                  </div>
                )}
              </section>
            </div>

            <aside className="qm-order-details-sidebar">
              <section className="qm-order-panel qm-order-payment-panel">
                <div className="qm-order-panel-heading">
                  <div>
                    <p className="qm-order-eyebrow">PAYMENT</p>
                    <h2>Payment details</h2>
                  </div>
                  <CreditCard size={22} />
                </div>

                <div className="qm-order-payment-status">
                  <span>Payment status</span>
                  <span
                    className={`qm-order-pill ${getPaymentStatusClass(paymentStatus)}`}
                  >
                    {paymentStatus}
                  </span>
                </div>

                {order.transactionId && (
                  <div className="qm-order-payment-row">
                    <span>Transaction ID</span>
                    <strong>{order.transactionId}</strong>
                  </div>
                )}

                {order.paymentDate && (
                  <div className="qm-order-payment-row">
                    <span>Payment date</span>
                    <strong>{formatDate(order.paymentDate)}</strong>
                  </div>
                )}

                <div className="qm-order-payment-row">
                  <span>Order date</span>
                  <strong>{formatDate(order.orderDate)}</strong>
                </div>

                {canRetryPayment && (
                  <button
                    type="button"
                    className="qm-order-retry-button"
                    onClick={handleRetryPayment}
                    disabled={retrying}
                  >
                    <RefreshCw
                      size={16}
                      className={retrying ? "qm-order-spinning" : ""}
                    />
                    {retrying ? "Retrying payment..." : "Retry payment"}
                  </button>
                )}
              </section>

              <section className="qm-order-panel qm-order-price-panel">
                <div className="qm-order-panel-heading">
                  <div>
                    <p className="qm-order-eyebrow">BILLING</p>
                    <h2>Order summary</h2>
                  </div>
                  <ShieldCheck size={22} />
                </div>

                <div className="qm-order-price-row">
                  <span>Items subtotal</span>
                  <strong>
                    {formatCurrency(order.subtotal ?? order.totalAmount)}
                  </strong>
                </div>

                {order.deliveryFee != null && (
                  <div className="qm-order-price-row">
                    <span>Delivery fee</span>
                    <strong>
                      {Number(order.deliveryFee) === 0
                        ? "FREE"
                        : formatCurrency(order.deliveryFee)}
                    </strong>
                  </div>
                )}

                {order.totalTaxableAmount != null && (
                  <div className="qm-order-gst-box">
                    <h3>GST Summary</h3>

                    <div className="qm-order-price-row">
                      <span>Taxable value</span>
                      <strong>
                        {formatCurrency(order.totalTaxableAmount)}
                      </strong>
                    </div>

                    <div className="qm-order-price-row">
                      <span>CGST</span>
                      <strong>{formatCurrency(order.cgstAmount)}</strong>
                    </div>

                    <div className="qm-order-price-row">
                      <span>SGST</span>
                      <strong>{formatCurrency(order.sgstAmount)}</strong>
                    </div>

                    <div className="qm-order-price-row">
                      <span>IGST</span>
                      <strong>{formatCurrency(order.igstAmount)}</strong>
                    </div>

                    <div className="qm-order-price-row qm-order-gst-total">
                      <span>Total GST</span>
                      <strong>{formatCurrency(order.totalTaxAmount)}</strong>
                    </div>
                  </div>
                )}

                <div className="qm-order-grand-total">
                  <span>Total paid / payable</span>
                  <strong>{formatCurrency(order.totalAmount)}</strong>
                </div>
              </section>

              <div className="qm-order-security-note">
                <ShieldCheck size={18} />
                <span>
                  Your order information is securely stored by VillageBasket.
                </span>
              </div>
            </aside>
          </div>

          <div className="qm-order-bottom-actions">
            <Link to="/home" className="qm-order-secondary-button">
              Continue shopping
            </Link>

            <button
              type="button"
              className="qm-order-primary-button"
              onClick={() => navigate("/orders")}
            >
              View all orders
            </button>
          </div>
        </div>
      </main>
    </>
  );
}

export default OrderDetails;
