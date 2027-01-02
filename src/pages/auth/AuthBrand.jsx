import { Link } from "react-router-dom";
import { BadgeCheck, Truck, Tags } from "lucide-react";
import BrandLogo from "../../components/BrandLogo";

export default function AuthBrand({ register }) {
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
        <h2>
          {register ? "Join our village." : "Fresh Groceries."}
          <br />
          <span>{register ? "Shop together." : "Happier Homes."}</span>
        </h2>
        <p>Shop smart. Live better.</p>
        <ul>
          <li>
            <BadgeCheck />
            Quality
            <br />
            groceries
          </li>
          <li>
            <Truck />
            Reliable
            <br />
            delivery
          </li>
          <li>
            <Tags />
            Everyday
            <br />
            deals
          </li>
        </ul>
      </div>
      <svg
        className="vb-wave"
        viewBox="0 0 140 800"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path fill="#09318D" d="M31 0Q-32 161 46 380T6 800H140V0Z" />
        <path fill="#E91E8C" d="M66 0Q-36 176 46 380T0 800H140V0Z" />
        <path fill="#eff6ff" d="M136 0Q-44 143 46 380T35 800H140V0Z" />
      </svg>
    </aside>
  );
}
