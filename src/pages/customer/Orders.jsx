import { brandLabel } from "../../brand";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  ChevronRight,
  CheckCircle2,
  Clock3,
  Package,
  RefreshCw,
  ShoppingBag,
} from "lucide-react";
import QuickMartHeader from "../../components/layout/QuickMartHeader";
import { useAuth } from "../../context/useAuth";
import {
  getOrdersByUserId,
  getOrderStatus,
  retryOrderPayment,
} from "../../services/orderService";
import "../../styles/orders.css";

const STATUS_REFRESH_INTERVAL = 10000;
const ORDER_HISTORY_REFRESH_INTERVAL = 30000;

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);

const formatDate = (value) => {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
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

const filters = {
  "All Orders": [],
  Pending: ["PENDING"],
  Confirmed: ["CONFIRMED", "PROCESSING", "READY_FOR_PICKUP"],
  "Out for delivery": ["SHIPPED", "OUT_FOR_DELIVERY"],
  Delivered: ["DELIVERED"],
  Cancelled: ["CANCELLED"],
};
function getErrorMessage(error, fallback) {
  return (
    error.response?.data?.message ||
    error.response?.data?.error ||
    error.message ||
    fallback
  );
}

function Orders() {
  const [filter, setFilter] = useState("All Orders");
  const { user, loading: authLoading } = useAuth();

  const userId = user?.userId ?? user?.id;
  const isCustomer = String(user?.role || "").toUpperCase() === "CUSTOMER";

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [retryingOrderId, setRetryingOrderId] = useState(null);

  // Prevent overlapping API requests.
  const ordersRequestInFlightRef = useRef(false);
  const orderStatusRefreshInFlightRef = useRef(false);

  // Lets background polling access the latest order list without
  // recreating its interval after every React render.
  const ordersRef = useRef([]);

  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  /**
   * Refresh statuses independently of the order-history request.
   * A slow status endpoint will not delay rendering the order cards.
   */
  const refreshOrderStatuses = useCallback(async (orderList) => {
    if (
      !Array.isArray(orderList) ||
      orderList.length === 0 ||
      orderStatusRefreshInFlightRef.current
    ) {
      return;
    }

    orderStatusRefreshInFlightRef.current = true;

    try {
      const results = await Promise.all(
        orderList.map(async (order) => {
          if (order?.orderId == null) {
            return null;
          }

          try {
            const latestStatus = await getOrderStatus(order.orderId);

            return {
              orderId: String(order.orderId),
              status: latestStatus,
            };
          } catch {
            // Keep the current status if an individual request fails.
            return null;
          }
        }),
      );

      const statusByOrderId = new Map(
        results
          .filter((result) => result?.status)
          .map((result) => [result.orderId, result.status]),
      );

      setOrders((currentOrders) =>
        currentOrders.map((order) => {
          const latestStatus = statusByOrderId.get(String(order.orderId));

          return latestStatus ? { ...order, ...latestStatus } : order;
        }),
      );
    } catch (refreshError) {
      console.warn("Unable to refresh order statuses:", refreshError);
    } finally {
      orderStatusRefreshInFlightRef.current = false;
    }
  }, []);

  /**
   * Load order history first and render it immediately.
   * Status requests run asynchronously in the background.
   */
  const loadOrders = useCallback(
    async (showLoader = true) => {
      if (userId == null || userId === "") {
        setOrders([]);
        ordersRef.current = [];
        setError("Your account ID could not be found. Please sign in again.");
        setLoading(false);
        return;
      }

      if (ordersRequestInFlightRef.current) {
        return;
      }

      ordersRequestInFlightRef.current = true;

      if (showLoader) {
        setLoading(true);
      }

      setError("");

      try {
        const response = await getOrdersByUserId(userId);

        const orderList = Array.isArray(response) ? response : [];

        const sortedOrders = [...orderList].sort(
          (a, b) =>
            new Date(b.orderDate || 0).getTime() -
            new Date(a.orderDate || 0).getTime(),
        );

        // Update the page immediately; do not wait for status APIs.
        ordersRef.current = sortedOrders;
        setOrders(sortedOrders);

        // Refresh payment/order statuses without blocking the UI.
        void refreshOrderStatuses(sortedOrders);
      } catch (requestError) {
        setError(
          getErrorMessage(
            requestError,
            "Unable to load your orders. Please try again.",
          ),
        );
      } finally {
        ordersRequestInFlightRef.current = false;
        setLoading(false);
      }
    },
    [userId, refreshOrderStatuses],
  );

  // Initial order-history load.

  useEffect(() => {
    if (authLoading || !user || !isCustomer) {
      return undefined;
    }

    let cancelled = false;

    // Defer the initial load so state updates don't occur
    // synchronously inside the effect.
    const timeoutId = window.setTimeout(() => {
      if (!cancelled) {
        void loadOrders(true);
      }
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [authLoading, user, isCustomer, loadOrders]);

  // Poll statuses every 10 seconds and refresh order history every 30.
  useEffect(() => {
    if (authLoading || !user || !isCustomer || userId == null) {
      return undefined;
    }

    const isPageVisible = () => document.visibilityState === "visible";

    const refreshStatuses = () => {
      if (isPageVisible()) {
        void refreshOrderStatuses(ordersRef.current);
      }
    };

    const refreshHistory = () => {
      if (isPageVisible()) {
        void loadOrders(false);
      }
    };

    const statusIntervalId = window.setInterval(
      refreshStatuses,
      STATUS_REFRESH_INTERVAL,
    );

    const historyIntervalId = window.setInterval(
      refreshHistory,
      ORDER_HISTORY_REFRESH_INTERVAL,
    );

    const refreshWhenReturning = () => {
      if (isPageVisible()) {
        void loadOrders(false);
        void refreshOrderStatuses(ordersRef.current);
      }
    };

    window.addEventListener("focus", refreshWhenReturning);
    document.addEventListener("visibilitychange", refreshWhenReturning);

    return () => {
      window.clearInterval(statusIntervalId);
      window.clearInterval(historyIntervalId);

      window.removeEventListener("focus", refreshWhenReturning);

      document.removeEventListener("visibilitychange", refreshWhenReturning);
    };
  }, [authLoading, user, isCustomer, userId, loadOrders, refreshOrderStatuses]);

  const handleRetryPayment = async (order) => {
    if (retryingOrderId != null) return;

    setRetryingOrderId(order.orderId);
    setNotice(null);
    setError("");

    try {
      const result = await retryOrderPayment(order.orderId);
      const paymentStatus = normalizeStatus(result?.paymentStatus);

      if (paymentStatus === "SUCCESS") {
        setNotice({
          type: "success",
          message:
            `Payment for order #${order.orderId} succeeded. ` +
            "Your order status will update as inventory processing completes.",
        });
      } else if (paymentStatus === "FAILED") {
        setNotice({
          type: "error",
          message:
            `Payment for order #${order.orderId} failed. ` +
            "Please check the order status before trying again.",
        });
      } else {
        setNotice({
          type: "pending",
          message:
            `Payment for order #${order.orderId} is still pending. ` +
            "You can retry after the payment service becomes available.",
        });
      }

      await loadOrders(false);
      void refreshOrderStatuses(ordersRef.current);
    } catch (requestError) {
      setNotice({
        type: "error",
        message: getErrorMessage(
          requestError,
          "Unable to retry payment. Please try again later.",
        ),
      });

      await loadOrders(false);
    } finally {
      setRetryingOrderId(null);
    }
  };

  // Show the full-page loader only while the initial history is loading.
  // Background refreshes must not hide already displayed orders.
  if (authLoading || (loading && orders.length === 0 && user && isCustomer)) {
    return (
      <>
        <QuickMartHeader />
        <main className="qm-orders-page">
          <div className="qm-orders-container">
            <div className="qm-orders-loading" role="status">
              <span className="qm-orders-spinner" />
              <p>Loading your orders...</p>
            </div>
          </div>
        </main>
      </>
    );
  }

  if (!user) {
    return (
      <>
        <QuickMartHeader />
        <main className="qm-orders-page">
          <div className="qm-orders-container">
            <div className="qm-orders-message">
              <ShoppingBag size={42} />
              <h1>Sign in to view your orders</h1>
              <p>Your order history is available after you sign in.</p>
              <Link className="qm-orders-primary-btn" to="/home">
                Go to VillageBasket <ArrowRight size={17} />
              </Link>
            </div>
          </div>
        </main>
      </>
    );
  }

  if (!isCustomer) {
    return (
      <>
        <QuickMartHeader />
        <main className="qm-orders-page">
          <div className="qm-orders-container">
            <div className="qm-orders-message">
              <Package size={42} />
              <h1>My Orders</h1>
              <p>This page is available for customer accounts.</p>
              <Link className="qm-orders-primary-btn" to="/home">
                Back to Home <ArrowRight size={17} />
              </Link>
            </div>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <QuickMartHeader />

      <main className="qm-orders-page">
        <div className="qm-orders-container">
          <header className="qm-orders-header">
            <div>
              <p className="qm-orders-eyebrow">VILLAGEBASKET ACCOUNT</p>
              <h1>My Orders</h1>
              <p className="qm-orders-subtitle">
                View your purchases, payment status, and order progress.
              </p>
            </div>

            <button
              type="button"
              className="qm-orders-refresh-btn"
              onClick={() => void loadOrders(false)}
              disabled={retryingOrderId != null}
            >
              <RefreshCw size={17} />
              Refresh
            </button>
          </header>

          {notice && (
            <div className={`qm-orders-notice ${notice.type}`} role="status">
              {notice.type === "success" ? (
                <CheckCircle2 size={20} />
              ) : notice.type === "pending" ? (
                <Clock3 size={20} />
              ) : (
                <AlertCircle size={20} />
              )}

              <p>{notice.message}</p>

              <button
                type="button"
                aria-label="Dismiss message"
                onClick={() => setNotice(null)}
              >
                ×
              </button>
            </div>
          )}

          {error && (
            <div className="qm-orders-notice error" role="alert">
              <AlertCircle size={20} />
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void loadOrders(true)}
                disabled={loading}
              >
                Try again
              </button>
            </div>
          )}

          {!error && orders.length === 0 ? (
            <section className="qm-orders-message">
              <div className="qm-orders-empty-icon">
                <ShoppingBag size={35} />
              </div>
              <h2>No orders yet</h2>
              <p>When you place an order, you can follow its progress here.</p>
              <Link className="qm-orders-primary-btn" to="/home">
                Start shopping <ArrowRight size={17} />
              </Link>
            </section>
          ) : (
            <section className="qm-orders-list" aria-label="Order history">
              <nav className="vb-tabs" aria-label="Filter orders">
                {Object.keys(filters).map((label) => (
                  <button
                    key={label}
                    aria-pressed={filter === label}
                    onClick={() => setFilter(label)}
                  >
                    {label}
                  </button>
                ))}
              </nav>
              {filters[filter].length > 0 &&
                !orders.some((o) =>
                  filters[filter].includes(normalizeStatus(o.orderStatus)),
                ) && <p role="status">No orders in this category.</p>}
              {orders.map((order) => {
                if (
                  filters[filter].length &&
                  !filters[filter].includes(normalizeStatus(order.orderStatus))
                )
                  return null;
                const items = Array.isArray(order.items) ? order.items : [];

                const paymentStatus = normalizeStatus(order.paymentStatus);

                const orderStatus = normalizeStatus(order.orderStatus);

                const canRetry =
                  (paymentStatus === "PENDING" && orderStatus === "PENDING") ||
                  (paymentStatus === "FAILED" && orderStatus === "CANCELLED");

                return (
                  <article className="vb-order-row" key={order.orderId}>
                    <Link to={"/orders/" + order.orderId}>
                      {items[0]?.imageUrl ? (
                        <img src={items[0].imageUrl} alt="" />
                      ) : (
                        <Package size={30} />
                      )}
                      <div>
                        <strong>Order #{order.orderId}</strong>
                        <small>{formatDate(order.orderDate)}</small>
                        {items.length > 0 && (
                          <small>
                            {brandLabel(items[0].productName)}
                            {items.length > 1
                              ? " + " + (items.length - 1) + " more"
                              : ""}
                          </small>
                        )}
                      </div>
                      <b>{formatCurrency(order.totalAmount)}</b>
                      <span className={"vb-status " + orderStatus}>
                        {orderStatus.toLowerCase().replaceAll("_", " ")}
                      </span>
                      <ChevronRight />
                    </Link>
                    {canRetry && (
                      <div className="vb-retry">
                        Payment {paymentStatus.toLowerCase()}
                        <button
                          className="qm-orders-retry-btn"
                          disabled={retryingOrderId != null}
                          onClick={() => handleRetryPayment(order)}
                        >
                          {retryingOrderId === order.orderId
                            ? "Retrying…"
                            : "Retry payment"}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )}

          <div className="qm-orders-continue">
            <Link to="/home">
              Continue shopping <ArrowRight size={17} />
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}

export default Orders;
