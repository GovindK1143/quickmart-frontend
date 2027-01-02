import BrandLogo from "../BrandLogo";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Search,
  MapPin,
  ShoppingCart,
  ChevronDown,
  Menu,
  UserRound,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { useCart } from "../../context/useCart";
import "../../styles/quickmart-home.css";
import { useStoreLocation } from "../../context/StoreLocationContext";

const defaults = [
  "Fruits & Vegetables",
  "Dairy & Bakery",
  "Daily Staples",
  "Snacks Store",
  "Beverages",
  "Cleaning & Household",
  "Beauty & Hygiene",
];
function categoryLink(name) {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return "/category/" + slug + "?name=" + encodeURIComponent(name);
}
export default function QuickMartHeader({
  searchText,
  onSearchChange,
  categories = [],
}) {
  const navigate = useNavigate(),
    location = useLocation();
  const { user, logout } = useAuth(),
    { cart } = useCart();
  const {
    stores,
    selectedStore,
    selectedStoreId,
    loading,
    error,
    refreshStores,
    selectStore,
  } = useStoreLocation();
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    function close(e) {
      if (
        e.key === "Escape" ||
        (e.type === "pointerdown" && !ref.current?.contains(e.target))
      )
        setMenu("");
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  const choices = [
    ...new Map(
      (categories.length ? categories : defaults)
        .filter((c) => typeof c === "string" && c.trim())
        .map((c) => [categoryLink(c).split("?")[0], c]),
    ).values(),
  ];
  function search(e) {
    e.preventDefault();
    const term = (searchText ?? query).trim();
    if (onSearchChange)
      document
        .querySelector("#smart-basket,.qm-category-title-row")
        ?.scrollIntoView();
    else navigate("/category/all?q=" + encodeURIComponent(term));
  }
  const name = selectedStore?.storeName?.replace(/^VillageBasket\s+/i, "");
  return (
    <header
      ref={ref}
      className="vb-header"
      onClick={(e) => {
        if (e.target.closest("a")) setMenu("");
      }}
    >
      <div className="vb-top">
        <Link
          className="vb-shop-logo"
          to="/home"
          aria-label="VillageBasket home"
        >
          <BrandLogo />
        </Link>
        <form role="search" onSubmit={search} className="vb-search">
          <input
            type="search"
            aria-label="Search products"
            placeholder="Search for products, brands and more…"
            value={searchText ?? query}
            onChange={(e) => (onSearchChange ?? setQuery)(e.target.value)}
          />
          <button aria-label="Search">
            <Search />
          </button>
        </form>
        {error ? (
          <button className="store-retry" onClick={refreshStores} title={error}>
            Retry stores
          </button>
        ) : (
          <label className="vb-store">
            <MapPin />
            <span>
              Deliver to<strong>{name || "Loading stores…"}</strong>
            </span>
            <ChevronDown size={16} />
            <select
              className="qm-store-selector"
              aria-label="Select delivery store"
              value={selectedStoreId ?? ""}
              aria-busy={loading}
              disabled={!stores.length}
              onChange={(e) => selectStore(e.target.value)}
            >
              {!stores.length && <option value="">Loading stores…</option>}
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.storeName}
                  {s.city && !s.storeName?.includes(s.city)
                    ? " · " + s.city
                    : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        {user ? (
          <div className="vb-dropdown">
            <button
              className="vb-account"
              aria-label="Account menu"
              aria-expanded={menu === "account"}
              onClick={() => setMenu(menu === "account" ? "" : "account")}
            >
              <UserRound />
            </button>
            {menu === "account" && (
              <div
                className="vb-menu"
                onClick={(event) => {
                  if (event.target.closest("a")) setMenu("");
                }}
              >
                <strong>{user.name}</strong>
                <Link to="/profile">My Profile</Link>
                <Link to="/orders">My Orders</Link>
                <Link to="/category/saved?name=Saved%20items">Saved items</Link>
                <button
                  onClick={() => {
                    setMenu("");
                    navigate("/home", { replace: true });
                    logout();
                  }}
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        ) : (
          <Link
            className="login-header-button"
            aria-label="Login / Sign Up"
            to="/login"
            state={{ backgroundLocation: location }}
          >
            <UserRound />
            <span>Login / Sign Up</span>
          </Link>
        )}
        <Link
          to="/cart"
          className="header-cart-button"
          aria-label={"View cart, " + cart.totalItems + " items"}
        >
          <ShoppingCart />
          {cart.totalItems > 0 && (
            <span className="header-cart-count">{cart.totalItems}</span>
          )}
        </Link>
      </div>
      <nav aria-label="Main navigation">
        <div className="vb-nav">
          <div className="vb-dropdown">
            <button
              aria-label="All Categories"
              onClick={() => setMenu(menu === "category" ? "" : "category")}
              aria-expanded={menu === "category"}
            >
              <Menu size={21} />
              <span>All Categories</span>
              <ChevronDown size={16} />
            </button>
            {menu === "category" && (
              <div
                className="vb-menu"
                onClick={(event) => {
                  if (event.target.closest("a")) setMenu("");
                }}
              >
                <Link to="/category/all">All products</Link>
                <Link to="/category/saved?name=Saved%20items">Saved items</Link>
                {choices.map((c) => (
                  <Link key={c} to={categoryLink(c)}>
                    {c}
                  </Link>
                ))}
              </div>
            )}
          </div>
          <NavLink to="/home">Home</NavLink>
          <NavLink to="/category/top-offers?name=Offers">Offers</NavLink>
          <NavLink to="/orders">My Orders</NavLink>
          <NavLink to="/contact">Contact Us</NavLink>
        </div>
      </nav>
    </header>
  );
}
