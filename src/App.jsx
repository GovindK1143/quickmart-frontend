import { BrowserRouter } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";
import { StoreLocationProvider } from "./context/StoreLocationContext";
import { CartProvider } from "./context/CartContext";

import AppRoutes from "./routes/AppRoutes";
import "./App.css";

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <StoreLocationProvider>
          <CartProvider>
            <AppRoutes />
          </CartProvider>
        </StoreLocationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
