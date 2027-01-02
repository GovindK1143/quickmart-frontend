import AuthBrand from "./AuthBrand";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Smartphone,
  UsersRound,
  X,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { sendOtp } from "../../services/authService";
import "../../styles/login.css";

function Login({ isModal = false, onClose }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, loginOtp } = useAuth();
  const [name, setName] = useState(
    () => localStorage.getItem("vb_login_id") || "",
  );
  const [remember, setRemember] = useState(Boolean(name));
  const [secret, setSecret] = useState("");
  const [visible, setVisible] = useState(false);
  const [otp, setOtp] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!isModal) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const escape = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", escape);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", escape);
    };
  }, [isModal, onClose]);
  function switchMode() {
    setOtp(!otp);
    setSecret("");
    setVisible(false);
    setSent(false);
    setError("");
    if (!otp && !/^\d+$/.test(name)) setName("");
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const id = name.trim();
    setError("");
    setBusy(true);
    try {
      if (otp && !sent) {
        await sendOtp(id);
        setSent(true);
        return;
      }
      if (otp) await loginOtp(id, secret.trim());
      else await login(id, secret);
      if (remember) localStorage.setItem("vb_login_id", id);
      else localStorage.removeItem("vb_login_id");
      const dest = location.state?.from;
      navigate(
        dest?.pathname
          ? { pathname: dest.pathname, search: dest.search, hash: dest.hash }
          : "/home",
        { replace: true },
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          (otp
            ? "Check your mobile number or code and try again."
            : "Check your email or mobile number and password."),
      );
    } finally {
      setBusy(false);
    }
  }
  const card = (
    <main className="login-background-card">
      <AuthBrand />
      <section className="vb-access">
        <h1 id="login-title">
          <UsersRound fill="currentColor" />
          Customer Login
        </h1>
        <p>
          {otp
            ? sent
              ? "Enter the code for " + name
              : "Use your registered mobile number."
            : "Welcome back! Please login to continue."}
        </p>
        <form onSubmit={submit}>
          <label className="vb-credential">
            {otp ? <Smartphone /> : <Mail />}
            <input
              name="username"
              id="username"
              aria-label={
                otp ? "Mobile number" : "Email address or mobile number"
              }
              type={otp ? "tel" : "text"}
              autoComplete="username"
              placeholder={
                otp ? "Mobile number" : "Email Address or Mobile Number"
              }
              readOnly={sent}
              pattern={otp ? "[6-9][0-9]{9}" : undefined}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
          {(!otp || sent) && (
            <label className="vb-credential">
              <LockKeyhole />
              <input
                id="password"
                name="password"
                aria-label={otp ? "One-time code" : "Password"}
                type={visible || otp ? "text" : "password"}
                inputMode={otp ? "numeric" : undefined}
                autoComplete={otp ? "one-time-code" : "current-password"}
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder={otp ? "One-time code" : "Password"}
                required
              />
              {!otp && (
                <button
                  type="button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <Eye /> : <EyeOff />}
                </button>
              )}
            </label>
          )}
          {otp && sent && (
            <p role="status">
              In development, find the code in the authentication service
              console.{" "}
              <button
                type="button"
                onClick={() => {
                  setSent(false);
                  setSecret("");
                }}
              >
                Change number or resend
              </button>
            </p>
          )}
          <div className="vb-login-options">
            <label>
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              Remember my ID
            </label>
            {!otp && (
              <button
                disabled={busy}
                type="button"
                onClick={switchMode}
                title="Sign in with a mobile code"
              >
                Forgot Password?
              </button>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="login-submit-button" disabled={busy}>
            {busy
              ? "Please wait…"
              : otp
                ? sent
                  ? "Verify & Login"
                  : "Send OTP"
                : "Login"}
            <ArrowRight />
          </button>
        </form>
        <div className="vb-or">OR</div>
        <button disabled={busy} className="vb-other-login" onClick={switchMode}>
          {otp ? <LockKeyhole /> : <Smartphone />} Login with{" "}
          {otp ? "Password" : "OTP"}
        </button>
        <p className="vb-register-link">
          Don’t have an account?{" "}
          <Link
            className="register-link-button"
            to="/register"
            state={location.state}
          >
            Register Now
          </Link>
        </p>
      </section>
    </main>
  );
  return isModal ? (
    <div
      className="login-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-title"
        className="login-modal-dialog"
      >
        <button
          className="login-modal-close"
          aria-label="Close login"
          onClick={onClose}
        >
          <X />
        </button>
        {card}
      </div>
    </div>
  ) : (
    card
  );
}
export default Login;
