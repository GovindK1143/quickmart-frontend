// Translate old display labels without changing IDs, login emails or saved records.
export function brandLabel(label) {
  return typeof label === "string"
    ? label.replace(/\bQuickMart\b(?!@|\.com)/gi, "VillageBasket")
    : label;
}

export function publicProduct(product) {
  return (
    product && {
      ...product,
      name: brandLabel(product.name),
      brand: brandLabel(product.brand),
    }
  );
}
