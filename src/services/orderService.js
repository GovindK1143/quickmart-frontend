import apiClient from "./apiClient";

export const getOrdersByUserId = async (userId) => {
  const response = await apiClient.get(`/orders/user/${userId}`);
  return response.data;
};

// Fetch complete details of one order.
export const getOrderDetails = async (orderId) => {
  const response = await apiClient.get(`/orders/${orderId}`);
  return response.data;
};

// Fetch the latest order and payment status.
export const getOrderStatus = async (orderId) => {
  const response = await apiClient.get(`/orders/${orderId}/status`);
  return response.data;
};

export const retryOrderPayment = async (orderId) => {
  const response = await apiClient.post(`/orders/${orderId}/retry-payment`);
  return response.data;
};

export const getAllOrders = async () => {
  const response = await apiClient.get("/orders/all");
  return response.data;
};
