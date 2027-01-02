import { savedIds, savedKey } from "../../saved";
import { useAuth } from "../../context/useAuth";
import { useStoreAvailability } from "../../context/useStoreAvailability";
import { publicProduct } from "../../brand";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ChevronRight, Eye, EyeOff, SlidersHorizontal } from "lucide-react";

import QuickMartHeader from "../../components/layout/QuickMartHeader";
import ProductGrid from "../../components/product/ProductGrid";
import { useStoreLocation } from "../../context/StoreLocationContext";

import {
  getActiveCategories,
  getAllProducts,
} from "../../services/productService";

import "../../styles/category-products.css";

const CATEGORY_KEYWORDS = {
  "dairy-and-bakery": [
    "milk",
    "bread",
    "curd",
    "butter",
    "paneer",
    "dairy",
    "bakery",
    "egg",
  ],
  "fruits-and-vegetables": [
    "fruit",
    "vegetable",
    "produce",
    "herb",
    "carrot",
    "potato",
    "onion",
  ],
  "fresh-vegetables": ["vegetable", "carrot", "potato", "onion", "tomato"],
  "fresh-fruits": ["fruit", "apple", "banana", "mango", "orange"],
  "cuts-and-exotics": ["exotic", "dragon fruit", "pomegranate", "cut fruit"],
  "herbs-and-seasonings": ["herb", "coriander", "seasoning", "mint"],
  "your-daily-staples": [
    "atta",
    "flour",
    "rice",
    "dal",
    "pulse",
    "grain",
    "oil",
    "ghee",
    "salt",
    "sugar",
    "staple",
  ],
  "daily-staples": [
    "atta",
    "flour",
    "rice",
    "dal",
    "pulse",
    "grain",
    "oil",
    "ghee",
    "salt",
    "sugar",
    "staple",
  ],
  "atta-and-flour": ["atta", "flour", "wheat"],
  "rice-and-rice-products": ["rice"],
  "dals-and-pulses": ["dal", "pulse", "lentil"],
  "cooking-oils-and-ghee": ["oil", "ghee"],
  "dry-fruits": ["dry fruit", "almond", "cashew", "nuts"],
  beverages: ["beverage", "drink", "tea", "coffee", "juice", "water"],
  "health-drinks": [
    "health drink",
    "malt",
    "nutrition",
    "boost",
    "horlicks",
    "pediasure",
  ],
  "tea-and-coffee": ["tea", "coffee"],
  "flavoured-milk": ["flavoured milk", "soy milk"],
  "snacks-store": [
    "snack",
    "munch",
    "chips",
    "biscuit",
    "cookie",
    "chocolate",
    "noodle",
    "pasta",
  ],
  "chai-time-snacks": ["snack", "biscuit", "namkeen"],
  "morning-starters": ["breakfast", "cereal", "oats"],
  "pasta-sauces-and-more": ["pasta", "sauce", "noodle"],
  "sweet-cravings": ["chocolate", "sweet", "candy"],
  "cleaning-and-household": [
    "household",
    "cleaning",
    "detergent",
    "disinfectant",
    "garbage",
    "freshener",
    "repellent",
  ],
  "beauty-and-hygiene": [
    "beauty",
    "hygiene",
    "personal care",
    "skin",
    "hair",
    "oral",
    "shaving",
    "soap",
    "shampoo",
    "perfume",
  ],
  "home-and-kitchen": [
    "home",
    "kitchen",
    "cookware",
    "utensil",
    "storage",
    "container",
    "decor",
    "laundry",
    "bathroom",
  ],
};

function normalizeList(response) {
  if (Array.isArray(response)) return response;

  return (
    response?.products ||
    response?.content ||
    response?.items ||
    response?.data ||
    []
  );
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function productMatches(product, categoryName, slug) {
  const category = String(product.category || "").toLowerCase();
  const name = String(product.name || "").toLowerCase();
  const brand = String(product.brand || "").toLowerCase();
  const exact = String(categoryName || "").toLowerCase();

  if (
    exact &&
    category &&
    (category === exact || category.includes(exact) || exact.includes(category))
  ) {
    return true;
  }

  const terms = CATEGORY_KEYWORDS[slug] || [];

  if (terms.length) {
    const searchable = `${category} ${name} ${brand}`;
    return terms.some((term) => searchable.includes(term));
  }

  return name.includes(exact) || category.includes(slug.replace(/-/g, " "));
}

function CategoryProducts() {
  const { categorySlug = "all" } = useParams();
  const [searchParams] = useSearchParams();

  const categoryName =
    searchParams.get("name") || categorySlug.replace(/-/g, " ");

  const {
    selectedStore,
    selectedStoreId,
    hasSelectedStore,
    loading: storesLoading,
    error: storeError,
  } = useStoreLocation();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [searchText, setSearchText] = useState(
    () => searchParams.get("q") || "",
  );
  const key = savedKey(useAuth().user);
  const [saved, setSaved] = useState(() => savedIds(key));
  useEffect(() => {
    const refresh = () => setSaved(savedIds(key));
    window.addEventListener("vb-saved", refresh);
    return () => window.removeEventListener("vb-saved", refresh);
  }, [key]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showFilters, setShowFilters] = useState(true);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [selectedBrands, setSelectedBrands] = useState([]);
  const [priceBand, setPriceBand] = useState("all");
  const [sortBy, setSortBy] = useState("relevance");

  // Load the global product catalogue and categories.
  useEffect(() => {
    let cancelled = false;

    Promise.all([getAllProducts(), getActiveCategories()])
      .then(([productResponse, categoryResponse]) => {
        if (cancelled) return;

        setProducts(
          normalizeList(productResponse)
            .map(publicProduct)
            .filter((product) => product && product.active !== false),
        );

        setCategories(Array.isArray(categoryResponse) ? categoryResponse : []);

        setError("");
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(
            requestError.response?.data?.message ||
              "Unable to load category products.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Match the selected category.
  const matchingProducts = useMemo(
    () =>
      products.filter((product) => {
        if (categorySlug === "saved") return saved.has(String(product.id));
        if (categorySlug === "all") return true;

        if (categorySlug === "top-offers") {
          return Number(product.mrp) > Number(product.sellingPrice);
        }

        return productMatches(product, categoryName, categorySlug);
      }),
    [products, categoryName, categorySlug, saved],
  );

  const {
    stock: availability,
    failed,
    retry,
  } = useStoreAvailability(
    selectedStoreId,
    matchingProducts.map((product) => product.id),
  );

  const brands = useMemo(
    () =>
      [
        ...new Set(
          matchingProducts.map((product) => product.brand).filter(Boolean),
        ),
      ].sort(),
    [matchingProducts],
  );

  // Apply search, stock, brand, price and sorting filters.
  const visibleProducts = useMemo(() => {
    let result = matchingProducts.map((product) => ({
      ...product,
      ...availability[product.id],
      selectedStoreId,
    }));

    const query = searchText.trim().toLowerCase();

    if (query) {
      result = result.filter((product) =>
        `${product.name || ""} ${product.brand || ""} ${product.category || ""}`
          .toLowerCase()
          .includes(query),
      );
    }

    if (inStockOnly) {
      result = result.filter(
        (product) =>
          product.availabilityLoaded && product.availableQuantity > 0,
      );
    }

    if (selectedBrands.length) {
      result = result.filter((product) =>
        selectedBrands.includes(product.brand),
      );
    }

    if (priceBand !== "all") {
      const [min, max] = priceBand.split("-").map(Number);

      result = result.filter(
        (product) =>
          Number(product.sellingPrice) >= min &&
          (!Number.isFinite(max) || Number(product.sellingPrice) <= max),
      );
    }

    if (sortBy === "price-low") {
      result.sort((a, b) => Number(a.sellingPrice) - Number(b.sellingPrice));
    } else if (sortBy === "price-high") {
      result.sort((a, b) => Number(b.sellingPrice) - Number(a.sellingPrice));
    } else if (sortBy === "name") {
      result.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    }

    return result;
  }, [
    matchingProducts,
    availability,
    selectedStoreId,
    searchText,
    inStockOnly,
    selectedBrands,
    priceBand,
    sortBy,
  ]);

  const toggleBrand = (brand) => {
    setSelectedBrands((current) =>
      current.includes(brand)
        ? current.filter((item) => item !== brand)
        : [...current, brand],
    );
  };

  const clearFilters = () => {
    setSearchText("");
    setInStockOnly(false);
    setSelectedBrands([]);
    setPriceBand("all");
    setSortBy("relevance");
  };

  return (
    <div className="quickmart-home qm-category-page">
      <QuickMartHeader
        searchText={searchText}
        onSearchChange={setSearchText}
        categories={categories}
        selectedCategory={categoryName}
      />

      <main className="qm-category-main">
        <div className="qm-category-breadcrumb">
          <Link to="/home">Home</Link>
          <ChevronRight size={15} />
          <span>{categoryName}</span>
        </div>

        <div className="qm-category-title-row">
          <div>
            <p className="section-eyebrow">SHOP VILLAGEBASKET</p>

            <h1>{categoryName === "all" ? "All Products" : categoryName}</h1>

            <p>
              {matchingProducts.length} products
              {selectedStore
                ? ` available to browse at ${selectedStore.storeName}`
                : " in this category"}
            </p>
          </div>

          <div className="qm-category-toolbar">
            <button
              type="button"
              className="qm-filter-toggle"
              onClick={() => setShowFilters((value) => !value)}
            >
              {showFilters ? <EyeOff size={16} /> : <Eye size={16} />}
              {showFilters ? "Hide Filter" : "Show Filter"}
            </button>

            <label className="qm-sort-control">
              Sort by
              <SlidersHorizontal size={15} />
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
              >
                <option value="relevance">Relevance</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="name">Name</option>
              </select>
            </label>
          </div>
        </div>

        {!hasSelectedStore ? (
          <div className="qm-category-store-prompt">
            <h2>{storesLoading ? "Loading stores…" : storeError}</h2>
            <p>Use the delivery selector above to check local stock.</p>
          </div>
        ) : (
          <div
            className={`qm-category-layout ${
              showFilters ? "with-filters" : "without-filters"
            }`}
          >
            {showFilters && (
              <aside className="qm-category-sidebar">
                <div className="qm-filter-heading">
                  <strong>Filters</strong>

                  <button type="button" onClick={clearFilters}>
                    Clear All
                  </button>
                </div>

                <section className="qm-filter-group">
                  <h3>Shop by Category</h3>

                  {categories.map((category) => (
                    <Link
                      className="qm-category-filter-link"
                      key={category}
                      to={`/category/${slugify(category)}?name=${encodeURIComponent(category)}`}
                    >
                      {category}
                    </Link>
                  ))}
                </section>

                <section className="qm-filter-group">
                  <h3>Availability</h3>

                  <label className="qm-filter-check">
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(event) => setInStockOnly(event.target.checked)}
                    />
                    In Stock Only
                  </label>
                </section>

                <section className="qm-filter-group">
                  <h3>Price</h3>

                  {[
                    [0, 50, "₹0 – ₹50"],
                    [51, 100, "₹51 – ₹100"],
                    [101, 200, "₹101 – ₹200"],
                    [201, 500, "₹201 – ₹500"],
                    [501, Infinity, "Above ₹500"],
                  ].map(([min, max, label]) => (
                    <label className="qm-filter-check" key={label}>
                      <input
                        type="radio"
                        name="priceBand"
                        checked={
                          priceBand ===
                          (Number.isFinite(max)
                            ? `${min}-${max}`
                            : `${min}-Infinity`)
                        }
                        onChange={() => setPriceBand(`${min}-${max}`)}
                      />
                      {label}
                    </label>
                  ))}

                  <label className="qm-filter-check">
                    <input
                      type="radio"
                      name="priceBand"
                      checked={priceBand === "all"}
                      onChange={() => setPriceBand("all")}
                    />
                    All prices
                  </label>
                </section>

                <section className="qm-filter-group">
                  <h3>Brands</h3>

                  {brands.slice(0, 12).map((brand) => (
                    <label className="qm-filter-check" key={brand}>
                      <input
                        type="checkbox"
                        checked={selectedBrands.includes(brand)}
                        onChange={() => toggleBrand(brand)}
                      />
                      {brand}
                    </label>
                  ))}
                </section>
              </aside>
            )}

            <section className="qm-category-results">
              <div className="qm-category-result-summary">
                <span>{visibleProducts.length} products</span>
                <span>
                  {selectedStore?.storeName} · {selectedStore?.city}
                </span>
              </div>

              {failed && (
                <p role="alert">
                  Some stock checks failed.{" "}
                  <button
                    type="button"
                    className="qm-retry-button"
                    onClick={retry}
                  >
                    Retry
                  </button>
                </p>
              )}
              {loading ? (
                <div className="qm-category-state">
                  Loading products and store availability…
                </div>
              ) : error ? (
                <div className="qm-category-state error">{error}</div>
              ) : visibleProducts.length ? (
                <ProductGrid products={visibleProducts} />
              ) : (
                <div className="qm-category-state">
                  No products match these filters.
                  <button type="button" onClick={clearFilters}>
                    Clear filters
                  </button>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

export default CategoryProducts;
