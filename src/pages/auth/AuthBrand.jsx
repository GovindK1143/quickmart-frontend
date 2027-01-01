import { Link } from "react-router-dom";
import BrandLogo from "../../components/BrandLogo";

export default function AuthBrand() {
  return (
    <aside className="login-brand-panel">
      <Link
        className="auth-brand-link"
        to="/home"
        aria-label="VillageBasket home"
      >
        <BrandLogo />
      </Link>
      <div className="auth-brand-copy">
        <h1>
          Fresh groceries.
          <br />
          Fast delivery.
        </h1>
        <p>
          Shop your everyday essentials from a store near you and get them
          delivered to your doorstep.
        </p>
        {["Quality products", "Fast delivery", "Easy shopping"].map(
          (feature) => (
            <div className="login-feature" key={feature}>
              <span aria-hidden="true">✓</span>
              <span>{feature}</span>
            </div>
          ),
        )}
      </div>
    </aside>
  );
}
