import { useEffect, useState } from "react";
import {
  login as loginApi,
  getCurrentUser,
  verifyOtp,
} from "../services/authService";
import { storage } from "../utils/storage";
import { AuthContext } from "./authContextValue";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [logoutInProgress, setLogoutInProgress] = useState(false);

  useEffect(() => {
    const initializeAuth = async () => {
      const token = storage.getToken();

      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const session = await getCurrentUser();

        const storedUser = storage.getUser();

        if (
          session.role === "CUSTOMER" &&
          storedUser?.role === "CUSTOMER" &&
          session.username?.toLowerCase() === storedUser.email?.toLowerCase()
        ) {
          setUser(storedUser);
        } else {
          storage.clear();
          setUser(null);
        }
      } catch {
        storage.clear();
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    initializeAuth();
  }, []);

  const startSession = (loginResponse) => {
    if (loginResponse.role !== "CUSTOMER" || !loginResponse.token) {
      storage.clear();
      throw new Error("Use a customer account to shop.");
    }
    storage.setToken(loginResponse.token);

    const loggedInUser = {
      userId: loginResponse.userId,
      name: loginResponse.name,
      email: loginResponse.email,
      mobile: loginResponse.mobile,
      role: loginResponse.role,
    };

    storage.setUser(loggedInUser);
    setLogoutInProgress(false);
    setUser(loggedInUser);

    return loggedInUser;
  };

  const logout = () => {
    setLogoutInProgress(true);
    storage.clear();
    setUser(null);
  };

  const updateUser = (updates) => {
    if (!user) {
      return null;
    }

    const updatedUser = {
      ...user,
      ...updates,
    };

    storage.setUser(updatedUser);
    setUser(updatedUser);

    return updatedUser;
  };

  const value = {
    user,
    loading,
    logoutInProgress,
    isAuthenticated: Boolean(user && storage.getToken()),
    login: async (name, password) =>
      startSession(await loginApi(name, password)),
    loginOtp: async (mobile, otp) => startSession(await verifyOtp(mobile, otp)),
    logout,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
