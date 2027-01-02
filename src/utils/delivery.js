// Mirrors order-service pricing. The order returned by the server is authoritative.
export const DELIVERY_THRESHOLD = 500;
export const deliveryCharge = (subtotal) =>
  Number(subtotal) < DELIVERY_THRESHOLD ? 30 : 0;
