import { savedIds, savedKey } from "../../saved";
import { useAuth } from "../../context/useAuth";
import { useMemo, useState } from "react";
import { Heart, Minus, Plus } from "lucide-react";
import { useCart } from "../../context/useCart";

function ProductCard({ product }) {
  const [imageError, setImageError] = useState(false);
  const [adding, setAdding] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const key = savedKey(useAuth().user);
  const id = String(product.id);
  const [lastLike, setLastLike] = useState(null);
  const liked = lastLike?.key === key ? lastLike.value : savedIds(key).has(id);
  function toggleSaved() {
    const ids = savedIds(key);
    if (liked) ids.delete(id);
    else ids.add(id);
    try {
      localStorage.setItem(key, JSON.stringify([...ids]));
      setLastLike({ key, value: !liked });
      window.dispatchEvent(new Event("vb-saved"));
    } catch {
      setError("Unable to save on this device.");
    }
  }
  const { cart, loading, addProduct, updateItem, removeItem } = useCart();

  const cartItem = useMemo(
    () =>
      cart.items.find((item) => Number(item.productId) === Number(product.id)),
    [cart.items, product.id],
  );

  const quantity = cartItem?.quantity || 0;

  const discountPercentage =
    product.mrp > product.sellingPrice
      ? Math.round(((product.mrp - product.sellingPrice) / product.mrp) * 100)
      : 0;

  // Selected-store inventory availability
  const availableQuantity = Number(product.availableQuantity ?? 0);

  const availabilityLoaded = product.availabilityLoaded === true;

  const isOutOfStock = availabilityLoaded && availableQuantity <= 0;

  const canAddToCart =
    !loading &&
    !!product.selectedStoreId &&
    availabilityLoaded &&
    availableQuantity >= 1;

  const isQuantityLimitReached =
    !canAddToCart || quantity + 1 > availableQuantity;

  const handleAddToCart = async () => {
    setError("");

    if (!canAddToCart || isQuantityLimitReached) return;

    try {
      setAdding(true);
      await addProduct(product);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          requestError.message ||
          "Unable to add product.",
      );
    } finally {
      setAdding(false);
    }
  };

  const handleIncrease = async () => {
    setError("");
    if (isQuantityLimitReached) return;

    try {
      setUpdating(true);

      await addProduct(product);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          requestError.message ||
          "Unable to update quantity.",
      );
    } finally {
      setUpdating(false);
    }
  };

  const handleDecrease = async () => {
    if (!cartItem || quantity <= 0) return;

    setError("");

    try {
      setUpdating(true);

      if (quantity === 1) {
        await removeItem(product.id);
        return;
      }

      await updateItem(product.id, quantity - 1);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          requestError.message ||
          "Unable to update quantity.",
      );
    } finally {
      setUpdating(false);
    }
  };

  return (
    <article className="smart-product-card">
      <div className="smart-product-image-wrapper">
        {discountPercentage > 0 && (
          <span className="smart-discount">{discountPercentage}% OFF</span>
        )}

        {product.imageUrl && !imageError ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            className="smart-product-image"
            onError={() => setImageError(true)}
          />
        ) : (
          <div className="smart-product-fallback">
            <span>🥬</span>
            <small>Fresh</small>
          </div>
        )}
      </div>

      <div className="smart-product-content">
        <p className="smart-product-brand">{product.brand || "fresh!"}</p>

        <h3 className="smart-product-name">{product.name}</h3>

        <div className="product-unit-selector">
          <span>{product.unit}</span>
        </div>

        <div className="smart-price-row">
          <strong>₹{product.sellingPrice}</strong>

          {product.mrp > product.sellingPrice && <span>₹{product.mrp}</span>}
        </div>
        {!product.selectedStoreId ? (
          <p className="product-stock-unavailable">
            Select a store to check availability
          </p>
        ) : product.availabilityFailed ? (
          <p className="product-stock-unavailable">Stock unavailable</p>
        ) : !availabilityLoaded ? (
          <p className="product-stock-unavailable">Checking availability...</p>
        ) : isOutOfStock ? (
          <p className="product-stock-out">Out of Stock</p>
        ) : (
          <p className="product-stock-available">
            {availableQuantity} available
          </p>
        )}

        {error && <p className="smart-product-error">{error}</p>}

        <div className="smart-product-actions">
          <button
            type="button"
            className={liked ? "wishlist-button liked" : "wishlist-button"}
            onClick={toggleSaved}
            aria-pressed={liked}
            aria-label={(liked ? "Unsave " : "Save ") + product.name}
          >
            <Heart size={23} fill={liked ? "currentColor" : "none"} />
          </button>

          {quantity === 0 ? (
            <button
              type="button"
              className="smart-add-button"
              disabled={!canAddToCart || adding}
              onClick={handleAddToCart}
            >
              {adding
                ? "Adding…"
                : !product.selectedStoreId
                  ? "Select Store"
                  : product.availabilityFailed
                    ? "Unavailable"
                    : !availabilityLoaded
                      ? "Checking…"
                      : isOutOfStock
                        ? "Out of Stock"
                        : "Add to cart"}
            </button>
          ) : (
            <div className="smart-quantity-control">
              <button
                type="button"
                className="smart-quantity-button"
                onClick={handleDecrease}
                disabled={loading || updating}
                aria-label="Decrease quantity"
              >
                <Minus size={22} />
              </button>

              <span className="smart-quantity-value">{quantity}</span>

              <button
                type="button"
                className="smart-quantity-button"
                onClick={handleIncrease}
                disabled={updating || isQuantityLimitReached}
                aria-label="Increase quantity"
              >
                <Plus size={22} />
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export default ProductCard;
