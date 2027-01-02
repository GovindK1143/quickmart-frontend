import Contact from "../pages/customer/Contact";
import { Route, Routes, useLocation, useNavigate } from "react-router-dom";

import Login from "../pages/auth/Login";
import Register from "../pages/auth/Register";
import ProtectedRoute from "./ProtectedRoute";
import Home from "../pages/customer/Home";
import Cart from "../pages/customer/Cart";
import Checkout from "../pages/customer/Checkout";
import Orders from "../pages/customer/Orders";
import Profile from "../pages/customer/Profile";
import { useEffect } from "react";
import { useAuth } from "../context/useAuth";
import CategoryProducts from "../pages/customer/CategoryProducts";
import OrderDetails from "../pages/customer/OrderDetails";

function CategoryRoute() {
  const { pathname, search } = useLocation();
  const { user } = useAuth();
  return (
    <CategoryProducts key={JSON.stringify([pathname, search, user?.userId])} />
  );
}

function NotFound() {
  return (
    <div className="page-placeholder">
      <h1>404</h1>
      <p>Page not found.</p>
    </div>
  );
}

function StaffPortal() {
  const url =
    import.meta.env.VITE_EMPLOYEE_PORTAL_URL || "http://localhost:5174/login";
  useEffect(() => {
    window.location.replace(url);
  }, [url]);
  return <a href={url}>Open employee sign-in</a>;
}

function RoleBasedHome() {
  const { loading } = useAuth();

  // Wait until the existing authentication session is checked.
  if (loading) {
    return (
      <div className="page-placeholder">
        <p>Loading...</p>
      </div>
    );
  }

  // Preserve the normal customer and guest homepage.
  return <Home />;
}

function AppRoutes() {
  const location = useLocation();
  const navigate = useNavigate();

  // Remember the page visible behind the login/register modal.
  const backgroundLocation = location.state?.backgroundLocation;

  const closeAuthModal = () => {
    if (backgroundLocation) {
      const { pathname, search, hash, state } = backgroundLocation;

      navigate({ pathname, search, hash }, { replace: true, state });
    } else {
      navigate("/home", { replace: true });
    }
  };

  return (
    <>
      <Routes location={backgroundLocation || location}>
        <Route path="/" element={<RoleBasedHome />} />
        <Route path="/home" element={<RoleBasedHome />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/contact" element={<Contact />} />

        <Route element={<ProtectedRoute allowedRoles={["CUSTOMER"]} />}>
          <Route path="/profile" element={<Profile />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/orders" element={<Orders />} />
          {/* Individual order details and tracking */}
          <Route path="/orders/:orderId" element={<OrderDetails />} />
        </Route>

        <Route path="/admin/*" element={<StaffPortal />} />
        <Route path="*" element={<NotFound />} />
        <Route path="/category/:categorySlug" element={<CategoryRoute />} />
      </Routes>

      {/* Existing login/register modal routing */}
      {backgroundLocation && (
        <Routes>
          <Route
            path="/login"
            element={<Login isModal onClose={closeAuthModal} />}
          />

          <Route
            path="/register"
            element={<Register isModal onClose={closeAuthModal} />}
          />
        </Routes>
      )}
    </>
  );
}

export default AppRoutes;
