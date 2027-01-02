import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Zap,
  LayoutGrid,
} from "lucide-react";
import {
  getActiveCategories,
  getAllProducts,
  getFeaturedProducts,
} from "../../services/productService";
import { useNavigate } from "react-router-dom";
import { useStoreLocation } from "../../context/StoreLocationContext";
import ProductGrid from "../../components/product/ProductGrid";
import BrandLogo from "../../components/BrandLogo";
import QuickMartHeader from "../../components/layout/QuickMartHeader";
import { useStoreAvailability } from "../../context/useStoreAvailability";
import { publicProduct } from "../../brand";

function normalizeProducts(response) {
  if (Array.isArray(response)) return response;

  const possibleLists = [
    response?.products,
    response?.content,
    response?.items,
    response?.data,
  ];
  return possibleLists.find(Array.isArray) ?? null;
}

function Home() {
  const [products, setProducts] = useState([]);
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [backendCategories, setBackendCategories] = useState([]);
  const [searchText, setSearchText] = useState("");

  const [showAllProducts, setShowAllProducts] = useState(false);
  const [loading, setLoading] = useState(true);
  const [featuredLoading, setFeaturedLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [slide, setSlide] = useState(0);
  const {
    selectedStore,
    selectedStoreId,
    loading: storesLoading,
    error: storeError,
  } = useStoreLocation();
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    getAllProducts()
      .then((response) => {
        const productList = normalizeProducts(response)?.map(publicProduct);

        if (!productList) {
          console.error("Unexpected /products/all response shape:", response);
          throw new Error(
            "The product service response was not a product list.",
          );
        }

        if (cancelled) return;

        setProducts(
          productList.filter((product) => product && product.active !== false),
        );
        setError("");
      })
      .catch((requestError) => {
        if (cancelled) return;

        console.error("Failed to load products:", {
          message: requestError.message,
          status: requestError.response?.status,
          response: requestError.response?.data,
          error: requestError,
        });
        setError(
          "Unable to load products. Please check the product service and try again.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    getActiveCategories()
      .then((response) => {
        if (!Array.isArray(response)) {
          throw new Error("The categories endpoint did not return a list.");
        }

        if (cancelled) return;

        const validCategories = response
          .filter((category) => typeof category === "string" && category.trim())
          .map((category) => category.trim());

        setBackendCategories([...new Set(validCategories)]);
      })
      .catch((requestError) => {
        if (!cancelled) {
          console.error("Failed to load product categories:", requestError);
        }
      });

    getFeaturedProducts()
      .then((response) => {
        const productList = normalizeProducts(response)?.map(publicProduct);

        if (!productList) {
          throw new Error(
            "The featured endpoint did not return a product list.",
          );
        }

        if (cancelled) return;

        setFeaturedProducts(
          productList.filter(
            (product) =>
              product && product.active !== false && product.featured === true,
          ),
        );
      })
      .catch((requestError) => {
        if (!cancelled) {
          console.error("Failed to load featured products:", requestError);
        }
      })
      .finally(() => {
        if (!cancelled) setFeaturedLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [loadAttempt]);

  const categories = useMemo(() => {
    const productCategories = products
      .map((product) => product.category)
      .filter((category) => typeof category === "string" && category.trim())
      .map((category) => category.trim());

    return [
      ...new Set(
        backendCategories.length > 0 ? backendCategories : productCategories,
      ),
    ];
  }, [backendCategories, products]);

  const filteredProducts = useMemo(() => {
    const normalizedSearch = searchText.trim().toLowerCase();

    return products.filter((product) => {
      const matchesSearch =
        !normalizedSearch ||
        product.name?.toLowerCase().includes(normalizedSearch) ||
        product.brand?.toLowerCase().includes(normalizedSearch) ||
        product.category?.toLowerCase().includes(normalizedSearch);

      return matchesSearch;
    });
  }, [products, searchText]);

  const hasActiveFilters = Boolean(searchText.trim());

  const defaultFeaturedProducts = useMemo(() => {
    // If the featured endpoint fails, fall back only to products explicitly marked featured.
    const source =
      featuredProducts.length > 0
        ? featuredProducts
        : products.filter((product) => product.featured === true);

    return source.filter((product) => product && product.active !== false);
  }, [featuredProducts, products]);

  const showFeatured = !hasActiveFilters && !showAllProducts;
  const feed = hasActiveFilters
    ? filteredProducts
    : showAllProducts || !defaultFeaturedProducts.length
      ? products
      : defaultFeaturedProducts;
  const waitingForFeatured =
    showFeatured && featuredLoading && !defaultFeaturedProducts.length;
  const primary = useStoreAvailability(
    selectedStoreId,
    waitingForFeatured ? [] : feed.map((product) => product.id),
  );
  // A store may carry groceries but none of the featured products.
  const soldOut =
    showFeatured &&
    defaultFeaturedProducts.length > 0 &&
    feed.every((product) => primary.stock[product.id]?.availableQuantity < 1);
  const featuredIds = new Set(feed.map((product) => product.id));
  const alternatives = soldOut
    ? products.filter((p) => !featuredIds.has(p.id))
    : [];
  const fallback = useStoreAvailability(
    selectedStoreId,
    alternatives.map((p) => p.id),
  );
  const { stock, failed, retry } = alternatives.length ? fallback : primary;
  const visibleProducts = (alternatives.length ? alternatives : feed).map(
    (product) => ({
      ...product,
      ...stock[product.id],
      selectedStoreId,
    }),
  );

  // Keep unavailable items discoverable, behind items shoppers can buy here.
  const unavailable = (item) =>
    item.availabilityFailed || item.availableQuantity < 1;
  visibleProducts.sort(
    (a, b) => Number(unavailable(a)) - Number(unavailable(b)),
  );

  const clearFilters = () => {
    setSearchText("");
    setShowAllProducts(false);
  };
  const banners = [
    [
      "Freshness",
      "at Your Doorstep",
      "Groceries, Essentials & More",
      "Shop Now",
      "/category/all",
    ],
    [
      "Everyday",
      "savings",
      "Explore this store’s offers",
      "See Offers",
      "/category/top-offers?name=Offers",
    ],
    [
      "Fresh picks",
      "for your family",
      "Fruits & vegetables",
      "Shop Fresh",
      "/category/fruits-and-vegetables?name=Fruits%20%26%20Vegetables",
    ],
  ];
  const [line1, line2, caption, cta, url] = banners[slide];
  const tiles = [
    ["🍎", "Fruits & Vegetables", "fruits-and-vegetables"],
    ["🥛", "Dairy & Bakery", "dairy-and-bakery"],
    ["🍚", "Daily Staples", "daily-staples"],
    ["🍿", "Snacks Store", "snacks-store"],
    ["🧴", "Cleaning & Household", "cleaning-and-household"],
    ["🧼", "Beauty & Hygiene", "beauty-and-hygiene"],
    [null, "More Categories", "all"],
  ];
  return (
    <div className="vb-shop" id="top">
      <QuickMartHeader
        searchText={searchText}
        onSearchChange={setSearchText}
        categories={categories}
      />
      <main className="vb-main">
        {!hasActiveFilters && (
          <>
            <section
              aria-label="Shop highlights"
              className={"vb-banner vb-slide-" + slide}
            >
              <button
                type="button"
                aria-label="Previous banner"
                onClick={() =>
                  setSlide((slide + banners.length - 1) % banners.length)
                }
              >
                <ChevronLeft />
              </button>
              <div aria-live="polite">
                <h1>
                  {line1}
                  <br />
                  {line2}
                </h1>
                <p>{caption}</p>
                <button onClick={() => navigate(url)}>
                  {cta}
                  <ArrowRight size={18} />
                </button>
              </div>
              <button
                type="button"
                aria-label="Next banner"
                onClick={() => setSlide((slide + 1) % banners.length)}
              >
                <ChevronRight />
              </button>
            </section>
            <nav className="vb-tiles" aria-label="Shop by category">
              {tiles.map(([emoji, label, slug]) => (
                <button
                  key={slug}
                  onClick={() =>
                    navigate(
                      "/category/" +
                        slug +
                        (slug === "all"
                          ? ""
                          : "?name=" + encodeURIComponent(label)),
                    )
                  }
                >
                  <span aria-hidden="true">{emoji || <LayoutGrid />}</span>
                  {label}
                </button>
              ))}
            </nav>
          </>
        )}
        <section id="smart-basket">
          <div className="vb-section-title">
            <h2>
              <Zap fill="currentColor" />
              {hasActiveFilters
                ? "Search results"
                : showAllProducts
                  ? "All Products"
                  : "Best Deals for You"}
            </h2>
            <button
              onClick={() =>
                hasActiveFilters
                  ? clearFilters()
                  : setShowAllProducts(!showAllProducts)
              }
            >
              {hasActiveFilters
                ? "Clear search"
                : showAllProducts
                  ? "Featured"
                  : "View All"}
              <ArrowRight size={18} />
            </button>
          </div>
          {selectedStore && (
            <p className="vb-stock-note">Stock at {selectedStore.storeName}</p>
          )}
          {failed && (
            <p role="alert">
              Some stock checks failed.{" "}
              <button type="button" className="qm-retry-button" onClick={retry}>
                Retry
              </button>
            </p>
          )}
          <div className="vb-catalog">
            {(loading && !(showFeatured && featuredProducts.length)) ||
            (storesLoading && !selectedStoreId) ||
            waitingForFeatured ? (
              <div className="catalogue-message qm-catalogue-message">
                <span className="qm-loading-dot" aria-hidden="true" />
                <p>Loading fresh products...</p>
              </div>
            ) : error && !visibleProducts.length ? (
              <div className="catalogue-message error qm-catalogue-message">
                <p>{error}</p>
                <button
                  type="button"
                  className="qm-retry-button"
                  onClick={() => {
                    setLoading(true);
                    setFeaturedLoading(true);
                    setError("");
                    setLoadAttempt((attempt) => attempt + 1);
                  }}
                >
                  Try Again
                </button>
              </div>
            ) : storeError ? (
              <p className="catalogue-message">
                {storeError} Retry in the store selector above.
              </p>
            ) : visibleProducts.length > 0 ? (
              <div className="vb-products">
                <ProductGrid products={visibleProducts} />
              </div>
            ) : (
              <div className="catalogue-message qm-catalogue-message">
                <h3>No products found</h3>
                <p>Try another search or category.</p>
                <button
                  type="button"
                  className="qm-retry-button"
                  onClick={clearFilters}
                >
                  Clear Filters
                </button>
              </div>
            )}
          </div>
        </section>
      </main>
      <footer className="vb-footer">
        <a href="#top">
          <BrandLogo />
        </a>
        <a href="/contact">Contact Us</a>
        <a href="/orders">My Orders</a>
        <a href="/category/saved?name=Saved%20items">Saved items</a>
        <a
          href={
            import.meta.env.VITE_EMPLOYEE_PORTAL_URL ||
            "http://localhost:5174/portal"
          }
        >
          Employee portal
        </a>
      </footer>
    </div>
  );
}
export default Home;
