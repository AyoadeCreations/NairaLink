import { useEffect } from "react";
import { Link, Route, Routes, useParams } from "react-router-dom";
import { BrandMark } from "./components/BrandMark";
import { AttributionBadge } from "./components/Modal";
import HomePage from "./pages/Home";
import CheckoutPage from "./pages/Checkout";
import DashboardPage from "./pages/Dashboard";
import WalletPage from "./pages/Wallet";

/** Short checkout links such as /t/demo are easier to share on WhatsApp. */
function CheckoutAlias() {
  const { slug } = useParams();
  return <CheckoutPage slugOverride={slug ?? ""} />;
}

function NotFound() {
  return (
    <div className="page page-narrow" style={{ paddingTop: 60 }}>
      <span className="eyebrow">404</span>
      <h1 className="title" style={{ fontSize: 48 }}>
        This page <em>no dey.</em>
      </h1>
      <p className="lede">The link you opened doesn't exist. Ask the merchant for a fresh one.</p>
      <Link className="btn btn-primary" to="/">
        Back to NairaLink
      </Link>
    </div>
  );
}

export default function App() {
  useEffect(() => {
    if (!window.location.hash) return;
  }, []);

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand" aria-label="NairaLink home">
          <BrandMark />
          <span>NairaLink</span>
        </Link>
        <nav className="topbar-nav">
          <Link to="/wallet">Wallet</Link>
          <Link to="/dashboard">For merchants</Link>
        </nav>
      </header>

      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/t/:slug" element={<CheckoutAlias />} />
        <Route path="/pay/:invoiceId" element={<CheckoutPage />} />
        <Route path="/wallet" element={<WalletPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/dashboard/:merchantId" element={<DashboardPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>

      <footer className="footer">
        <span>Simple naira checkout. Direct USDC settlement.</span>
        <span className="row" style={{ gap: 12 }}>
          <AttributionBadge />
        </span>
      </footer>
    </div>
  );
}
