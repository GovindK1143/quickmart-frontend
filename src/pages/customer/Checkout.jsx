import { deliveryCharge, DELIVERY_THRESHOLD } from "../../utils/delivery";
import { brandLabel } from "../../brand";
import { useCartAvailability } from "../../context/useStoreAvailability";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  LockKeyhole,
  ShieldCheck,
  Truck,
  CheckCircle2,
  MapPin,
  Smartphone,
  CreditCard,
  Landmark,
  Wallet,
} from "lucide-react";

import { useCart } from "../../context/useCart";
import QuickMartHeader from "../../components/layout/QuickMartHeader";
import { getMyAddresses } from "../../services/userService";
import "../../styles/checkout-address.css";
import { useStoreLocation } from "../../context/StoreLocationContext";
import { getProductById } from "../../services/productService";

function getCheckoutError(error) {
  return (
    error.response?.data?.message ||
    error.response?.data?.error ||
    error.message ||
    "Unable to place your order. Please try again."
  );
}

function formatAddress(address) {
  return [
    address.houseFlat,
    address.streetArea,
    address.city,
    address.state,
    address.pincode ? `PIN ${address.pincode}` : "",
    address.landmark ? `Near ${address.landmark}` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

function Checkout() {
  const { cart, loading, placeOrder, syncFailed, error, retrySync } = useCart();

  const {
    selectedStoreId,
    selectedStore,
    hasSelectedStore,
    loading: storesLoading,
  } = useStoreLocation();

  const {
    message: stockMessage,
    failed,
    retry,
  } = useCartAvailability(selectedStoreId, cart.items);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [addressesLoading, setAddressesLoading] = useState(true);
  const [addressLoadError, setAddressLoadError] = useState("");
  const [addressRetry, setAddressRetry] = useState(0);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [section, setSection] = useState("payment");
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState("UPI");

  const [placingOrder, setPlacingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [orderResult, setOrderResult] = useState(null);

  const paymentStatus = String(orderResult?.paymentStatus ?? "").toUpperCase();

  const orderId = orderResult?.orderId ?? orderResult?.id;
  const [gstExpanded, setGstExpanded] = useState(false);

  const paymentPending =
    orderResult !== null &&
    paymentStatus !== "SUCCESS" &&
    paymentStatus !== "FAILED";

  const selectedAddress = savedAddresses.find(
    (address) => String(address.id) === selectedAddressId,
  );

  const step = selectedAddress ? section : "address";
  const [checkoutProducts, setCheckoutProducts] = useState([]);
  const [gstLoading, setGstLoading] = useState(false);

  // Cart product subtotal (GST-inclusive).
  const productSubtotal = Number(cart.totalAmount || 0);

  // Delivery fee: ₹30 below ₹500; otherwise free.
  const deliveryFee = deliveryCharge(productSubtotal);

  const checkoutTotal = productSubtotal + deliveryFee;

  // Fetch product GST information.
  useEffect(() => {
    let cancelled = false;

    async function loadCheckoutProducts() {
      if (!cart.items?.length) {
        setCheckoutProducts([]);
        setGstLoading(false);
        return;
      }

      setGstLoading(true);

      try {
        const products = await Promise.all(
          cart.items.map((item) => getProductById(item.productId)),
        );

        if (!cancelled) {
          setCheckoutProducts(products);
        }
      } catch (error) {
        console.error("Unable to load GST information:", error);

        if (!cancelled) {
          setCheckoutProducts([]);
        }
      } finally {
        if (!cancelled) {
          setGstLoading(false);
        }
      }
    }

    void loadCheckoutProducts();

    return () => {
      cancelled = true;
    };
  }, [cart.items]);

  const roundMoney = (value) =>
    Math.round((Number(value) + Number.EPSILON) * 100) / 100;

  // Calculate GST using GST-inclusive product prices.
  const gstSummary = checkoutProducts.reduce(
    (totals, product) => {
      const cartItem = cart.items.find(
        (item) => Number(item.productId) === Number(product.id),
      );

      if (!cartItem) return totals;

      const quantity = Number(cartItem.quantity || 0);
      const unitPrice = Number(product.sellingPrice || 0);
      const gstRate = Number(product.gstRate || 0);

      const lineInclusive = roundMoney(unitPrice * quantity);

      const taxable =
        gstRate > 0
          ? roundMoney((lineInclusive * 100) / (100 + gstRate))
          : lineInclusive;

      const tax = roundMoney(lineInclusive - taxable);

      totals.taxable = roundMoney(totals.taxable + taxable);
      totals.tax = roundMoney(totals.tax + tax);

      return totals;
    },
    { taxable: 0, tax: 0 },
  );

  // IMPORTANT: selectedStore is already obtained from useStoreLocation()
  // at the top of Checkout(). Do not call the hook again here.
  const intraState =
    String(selectedAddress?.state || "")
      .trim()
      .toLowerCase() ===
    String(selectedStore?.state || "")
      .trim()
      .toLowerCase();

  const cgst = intraState ? roundMoney(gstSummary.tax / 2) : 0;
  const sgst = intraState ? roundMoney(gstSummary.tax - cgst) : 0;
  const igst = intraState ? 0 : gstSummary.tax;

  const formatMoney = (value) =>
    Number(value || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  // Load saved delivery addresses and prefer the default address.
  useEffect(() => {
    let cancelled = false;

    async function loadAddresses() {
      setAddressesLoading(true);
      setAddressLoadError("");

      try {
        const response = await getMyAddresses();
        const addresses = Array.isArray(response) ? response : [];

        if (cancelled) return;

        setSavedAddresses(addresses);

        const preferredAddress =
          addresses.find((address) => address.defaultAddress) ?? addresses[0];

        setSelectedAddressId(
          preferredAddress ? String(preferredAddress.id) : "",
        );
      } catch (error) {
        if (!cancelled) {
          setAddressLoadError(
            error.response?.status === 401
              ? "Your session may have expired. Please sign in again."
              : error.response?.data?.message ||
                  "Unable to load saved addresses. Please try again.",
          );
        }
      } finally {
        if (!cancelled) {
          setAddressesLoading(false);
        }
      }
    }

    void loadAddresses();

    return () => {
      cancelled = true;
    };
  }, [addressRetry]);

  const handlePlaceOrder = async () => {
    if (
      placingOrder ||
      syncFailed ||
      stockMessage ||
      !cart.items?.length ||
      paymentPending
    ) {
      return;
    }

    setCheckoutError("");

    if (addressesLoading) {
      setCheckoutError("Please wait while your addresses are loading.");
      return;
    }

    if (addressLoadError) {
      setCheckoutError(
        "Unable to verify your saved delivery address. Please retry loading addresses.",
      );
      return;
    }

    if (!selectedAddress) {
      setCheckoutError(
        "Please select a saved delivery address before placing your order.",
      );
      return;
    }

    if (
      storesLoading ||
      !hasSelectedStore ||
      !Number.isInteger(Number(selectedStoreId)) ||
      Number(selectedStoreId) <= 0
    ) {
      setCheckoutError("Please select an available VillageBasket store.");
      return;
    }

    setPlacingOrder(true);
    setOrderResult(null);

    try {
      const response = await placeOrder(
        Number(selectedStoreId),
        Number(selectedAddress.id),
        selectedPaymentMethod,
      );

      setOrderResult(response);

      const status = String(response?.paymentStatus ?? "PENDING").toUpperCase();

      if (status === "FAILED") {
        setCheckoutError(
          "Payment failed. Your cart has been preserved. " +
            "You can review your items and try placing a new order.",
        );
      }
    } catch (error) {
      setCheckoutError(getCheckoutError(error));
    } finally {
      setPlacingOrder(false);
    }
  };

  if (loading) {
    return (
      <div className="qm-page">
        <QuickMartHeader />
        <div className="qm-loading">
          <p>Loading checkout...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="qm-page">
      <QuickMartHeader />

      <main className="checkout-page">
        <Link to="/cart" className="back-shopping-link">
          <ArrowLeft size={18} />
          Back to Cart
        </Link>

        <div className="checkout-heading">
          <p className="section-eyebrow">VILLAGEBASKET CHECKOUT</p>
          <h1>Checkout</h1>
          <p>Review your delivery address and order before placing it.</p>
        </div>

        {stockMessage && !paymentPending && paymentStatus !== "SUCCESS" && (
          <p role="status">
            {stockMessage}{" "}
            {failed && (
              <button type="button" onClick={retry}>
                Retry
              </button>
            )}
          </p>
        )}
        {syncFailed ? (
          <div className="cart-error" role="alert">
            {error}{" "}
            <button type="button" onClick={retrySync}>
              Retry cart sync
            </button>
          </div>
        ) : orderResult && paymentStatus === "SUCCESS" ? (
          <div className="cart-empty" role="status">
            <div className="empty-cart-icon">
              <CheckCircle2 size={42} />
            </div>

            <h2>Order placed successfully!</h2>

            {orderId != null && (
              <p>
                Your order number is <strong>#{orderId}</strong>.
              </p>
            )}

            <p>
              Payment was successful. You can view your order details and
              current order status in My Orders.
            </p>

            <Link to="/orders" className="continue-shopping-button">
              View My Orders
            </Link>

            <Link
              to="/home"
              className="back-shopping-link"
              style={{
                justifyContent: "center",
                marginTop: "16px",
              }}
            >
              Continue Shopping
            </Link>
          </div>
        ) : cart.items.length === 0 ? (
          <div className="cart-empty">
            <div className="empty-cart-icon">🛒</div>
            <h2>Your cart is empty</h2>
            <p>Add products before continuing to checkout.</p>
            <Link to="/home" className="continue-shopping-button">
              Continue Shopping
            </Link>
          </div>
        ) : (
          <div className="checkout-layout">
            <nav className="vb-steps" aria-label="Checkout sections">
              {["Address", "Payment", "Review"].map((label, index) => {
                const name = label.toLowerCase();
                const active = step === name;
                const done =
                  !active &&
                  ((index === 0 && selectedAddress) ||
                    (index === 1 && step === "review"));
                return (
                  <a
                    key={name}
                    href={"#vb-checkout-" + name}
                    className={active ? "current" : done ? "done" : ""}
                    aria-current={active ? "step" : undefined}
                    onClick={() => setSection(name)}
                  >
                    <span>{done ? "✓" : index + 1}</span>
                    {label}
                  </a>
                );
              })}
            </nav>
            <section className="checkout-main-card">
              <div className="checkout-card-heading">
                <div>
                  <p className="section-eyebrow">ORDER</p>
                  <h2>Review your items</h2>
                </div>

                <span className="checkout-item-count">
                  {cart.totalItems} {cart.totalItems === 1 ? "item" : "items"}
                </span>
              </div>

              <div className="checkout-items">
                {cart.items.map((item) => (
                  <div key={item.productId} className="checkout-item">
                    <div className="checkout-item-image">
                      <img
                        src={item.imageUrl}
                        alt={brandLabel(item.productName)}
                      />
                    </div>

                    <div className="checkout-item-details">
                      <strong>{brandLabel(item.productName)}</strong>
                      <span>{brandLabel(item.brand)}</span>
                      <small>
                        {item.unit} × {item.quantity}
                      </small>
                    </div>

                    <strong className="checkout-item-price">
                      ₹{item.subtotal}
                    </strong>
                  </div>
                ))}
              </div>

              <section
                className="checkout-delivery-card"
                id="vb-checkout-address"
                aria-labelledby="delivery-address-heading"
              >
                <div className="checkout-delivery-heading">
                  <div>
                    <p className="section-eyebrow">DELIVERY ADDRESS</p>
                    <h2 id="delivery-address-heading">
                      Where should we deliver?
                    </h2>
                    <p>Select a saved address for this order.</p>
                  </div>

                  <Link to="/profile" className="checkout-manage-address-link">
                    Manage addresses
                  </Link>
                </div>

                {addressesLoading ? (
                  <p className="checkout-address-status" role="status">
                    Loading your saved addresses...
                  </p>
                ) : addressLoadError ? (
                  <div className="checkout-address-error" role="alert">
                    <p>{addressLoadError}</p>
                    <button
                      type="button"
                      className="checkout-address-retry"
                      onClick={() =>
                        setAddressRetry((previous) => previous + 1)
                      }
                    >
                      Retry
                    </button>
                  </div>
                ) : savedAddresses.length === 0 ? (
                  <div className="checkout-no-addresses">
                    <MapPin size={25} />
                    <strong>No saved delivery addresses</strong>
                    <p>
                      Add a delivery address in My Profile before placing your
                      order.
                    </p>
                    <Link
                      to="/profile"
                      className="checkout-manage-address-link"
                    >
                      Open My Profile
                    </Link>
                  </div>
                ) : (
                  <div className="checkout-address-list">
                    {savedAddresses.map((address) => {
                      const selected = selectedAddressId === String(address.id);

                      return (
                        <label
                          key={address.id}
                          className={`checkout-address-option ${
                            selected ? "selected" : ""
                          }`}
                        >
                          <input
                            type="radio"
                            name="deliveryAddress"
                            value={address.id}
                            checked={selected}
                            disabled={placingOrder || paymentPending}
                            onChange={(event) => {
                              setSelectedAddressId(event.target.value);
                              setSection("payment");
                            }}
                          />

                          <span className="checkout-address-option-content">
                            <span className="checkout-address-label-row">
                              <span className="checkout-address-label">
                                <MapPin size={15} />
                                {address.label}
                              </span>

                              {address.defaultAddress && (
                                <span className="checkout-default-badge">
                                  <CheckCircle2 size={14} />
                                  Default
                                </span>
                              )}

                              {selected && (
                                <span className="checkout-selected-badge">
                                  Selected
                                </span>
                              )}
                            </span>

                            <strong>{address.recipientName}</strong>
                            <span className="checkout-address-mobile">
                              {address.mobile}
                            </span>
                            <span className="checkout-address-full">
                              {formatAddress(address)}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </section>

              <section
                className="checkout-payment-card"
                id="vb-checkout-payment"
              >
                <div className="checkout-payment-heading">
                  <p className="section-eyebrow">PAYMENT</p>
                  <h2>Select Payment Method</h2>
                  <p>Choose your preferred payment option.</p>
                </div>

                <div className="checkout-payment-options">
                  {[
                    {
                      id: "UPI",
                      title: "UPI",
                      description: "Google Pay, PhonePe, Paytm",
                      Icon: Smartphone,
                    },
                    {
                      id: "CARD",
                      title: "Credit / Debit Card",
                      description: "Visa, Mastercard and RuPay",
                      Icon: CreditCard,
                    },
                    {
                      id: "NET_BANKING",
                      title: "Net Banking",
                      description: "Pay through your bank",
                      Icon: Landmark,
                    },
                    {
                      id: "WALLET",
                      title: "Wallet",
                      description: "Supported digital wallets",
                      Icon: Wallet,
                    },
                  ].map(({ id, title, description, Icon }) => (
                    <label
                      key={id}
                      className={`checkout-payment-option ${
                        selectedPaymentMethod === id ? "selected" : ""
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={id}
                        checked={selectedPaymentMethod === id}
                        disabled={placingOrder || paymentPending}
                        onChange={() => {
                          setSelectedPaymentMethod(id);
                          setSection("review");
                        }}
                      />

                      <Icon size={22} />

                      <span className="checkout-payment-option-content">
                        <strong>{title}</strong>
                        <small>{description}</small>
                      </span>

                      {selectedPaymentMethod === id && (
                        <CheckCircle2
                          className="checkout-payment-selected-icon"
                          size={19}
                        />
                      )}
                    </label>
                  ))}
                </div>

                <p className="checkout-payment-demo-note">
                  Payment is currently simulated by VillageBasket. The selected
                  method is for display only; no real UPI, card or wallet
                  transaction will be initiated.
                </p>
              </section>

              <div className="checkout-info-grid">
                <div>
                  <Truck size={21} />
                  <span>
                    <strong>Fast Delivery</strong>
                    <small>
                      {selectedStore?.storeName || "Your selected store"}
                    </small>
                  </span>
                </div>

                <div>
                  <ShieldCheck size={21} />
                  <span>
                    <strong>Secure Order</strong>
                    <small>Safe and reliable shopping</small>
                  </span>
                </div>
              </div>
            </section>

            <aside className="checkout-summary-card" id="vb-checkout-review">
              <div className="checkout-summary-heading">
                <h2>Order Summary</h2>
              </div>

              <div className="checkout-summary-row">
                <span>Items</span>
                <span>{cart.totalItems}</span>
              </div>

              <div className="checkout-summary-row">
                <span>Subtotal</span>
                <strong>₹{formatMoney(productSubtotal)}</strong>
              </div>

              <div className="checkout-summary-row">
                <span>Delivery & Handling Charges</span>
                <strong>
                  {deliveryFee === 0 ? (
                    <span className="free-delivery">FREE</span>
                  ) : (
                    `₹${formatMoney(deliveryFee)}`
                  )}
                </strong>
              </div>

              {deliveryFee > 0 && (
                <p className="checkout-delivery-hint">
                  Add ₹{formatMoney(DELIVERY_THRESHOLD - productSubtotal)} more
                  to get free delivery.
                </p>
              )}

              <div className="checkout-gst-summary">
                <button
                  type="button"
                  className="checkout-gst-toggle"
                  onClick={() => setGstExpanded((previous) => !previous)}
                  aria-expanded={gstExpanded}
                >
                  <strong>GST Summary</strong>

                  <span className="checkout-gst-toggle-right">
                    {gstLoading ? "Calculating..." : "GST included"}

                    <span
                      className={`checkout-gst-chevron ${
                        gstExpanded ? "expanded" : ""
                      }`}
                    >
                      ▼
                    </span>
                  </span>
                </button>

                {gstExpanded && (
                  <div className="checkout-gst-details">
                    {gstLoading ? (
                      <small>Calculating GST details...</small>
                    ) : checkoutProducts.length === cart.items.length ? (
                      <>
                        <div className="checkout-summary-row">
                          <span>Taxable Value</span>
                          <span>₹{formatMoney(gstSummary.taxable)}</span>
                        </div>

                        <div className="checkout-summary-row">
                          <span>CGST</span>
                          <span>₹{formatMoney(cgst)}</span>
                        </div>

                        <div className="checkout-summary-row">
                          <span>SGST</span>
                          <span>₹{formatMoney(sgst)}</span>
                        </div>

                        <div className="checkout-summary-row">
                          <span>IGST</span>
                          <span>₹{formatMoney(igst)}</span>
                        </div>

                        <div className="checkout-summary-row checkout-gst-total">
                          <strong>Total GST</strong>
                          <strong>₹{formatMoney(gstSummary.tax)}</strong>
                        </div>
                      </>
                    ) : (
                      <small>
                        GST details are temporarily unavailable. The final tax
                        calculation will be verified by VillageBasket.
                      </small>
                    )}
                  </div>
                )}
              </div>

              <div className="checkout-summary-row">
                <span>Payment Method</span>
                <strong>{selectedPaymentMethod.replace("_", " ")}</strong>
              </div>

              <div className="checkout-summary-total">
                <span>Total Payable</span>
                <strong>₹{formatMoney(checkoutTotal)}</strong>
              </div>

              {checkoutError && (
                <p className="checkout-error-message" role="alert">
                  {checkoutError}
                </p>
              )}

              {paymentPending && (
                <div className="checkout-pending-message" role="status">
                  Your order was submitted, but payment is still pending. Check
                  My Orders for its current status before attempting another
                  order.
                  {orderId != null && (
                    <p>
                      Order number: <strong>#{orderId}</strong>
                    </p>
                  )}
                  <Link to="/orders">View My Orders</Link>
                </div>
              )}

              <button
                type="button"
                className="place-order-button"
                onClick={handlePlaceOrder}
                disabled={
                  placingOrder ||
                  !!stockMessage ||
                  storesLoading ||
                  cart.items.length === 0 ||
                  paymentPending ||
                  addressesLoading ||
                  Boolean(addressLoadError) ||
                  !selectedAddress
                }
              >
                <LockKeyhole size={18} />
                {placingOrder
                  ? "Placing Order..."
                  : paymentPending
                    ? "Payment Pending"
                    : addressesLoading
                      ? "Loading Addresses..."
                      : !selectedAddress
                        ? "Select an Address"
                        : `Pay ₹${formatMoney(checkoutTotal)}`}
              </button>

              <p className="checkout-note">
                {placingOrder
                  ? "Please wait while we submit your order. Do not refresh this page."
                  : "Your order and payment status will be confirmed by VillageBasket."}
              </p>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}

export default Checkout;
