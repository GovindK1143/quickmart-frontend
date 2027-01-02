import { Link } from "react-router-dom";
import { MapPin, Phone } from "lucide-react";
import QuickMartHeader from "../../components/layout/QuickMartHeader";
import { useStoreLocation } from "../../context/StoreLocationContext";

export default function Contact() {
  const { stores, loading, error, selectedStoreId } = useStoreLocation();
  return (
    <>
      <QuickMartHeader />
      <main className="vb-main vb-help">
        <h1>Contact Us</h1>
        <p>
          For help with a delivery, open <Link to="/orders">My Orders</Link> and
          keep your order number ready when contacting your store.
        </p>
        {loading && <p>Loading stores…</p>}
        {error && <p role="alert">{error}</p>}
        {stores.map((s) => {
          const phone = s.phoneNumber || s.contactNumber || s.phone;
          return (
            <section key={s.id}>
              <h2>
                <MapPin />
                {s.storeName}
              </h2>
              {String(s.id) === String(selectedStoreId) && (
                <b>Your delivery store</b>
              )}
              <p>
                {[s.addressLine1, s.addressLine2, s.city, s.state, s.pincode]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              {phone && (
                <a href={"tel:" + String(phone).replace(/[^+0-9]/g, "")}>
                  <Phone size={16} /> {phone}
                </a>
              )}
              {s.email && <a href={"mailto:" + s.email}>{s.email}</a>}
              {!phone && !s.email && (
                <p>
                  Visit the store for assistance. Direct contact details are
                  unavailable.
                </p>
              )}
            </section>
          );
        })}
      </main>
    </>
  );
}
