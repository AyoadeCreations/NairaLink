import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  Clock3,
  Gauge,
  Link2,
  LockKeyhole,
  Play,
  ShieldCheck,
  Store,
  Wallet,
  Zap,
} from "lucide-react";
import { api, type Preview } from "../lib/api";
import { naira, tokenAmount, usd } from "../lib/format";
import { TokenAvatar } from "../components/TokenAvatar";
import { NairaAmount } from "../components/NairaAmount";

const SOL_ICON = "https://coin-images.coingecko.com/coins/images/4128/large/solana.png";
const USDC_ICON = "https://coin-images.coingecko.com/coins/images/6319/large/usdc.png";

const EXAMPLE_NGN = 35_000;

export default function HomePage() {
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    let live = true;
    api
      .preview(EXAMPLE_NGN)
      .then((data) => {
        if (live) setPreview(data);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const rate = preview?.rate.ngnPerUsd;
  const usdAmount = preview?.usd;
  const solAmount = preview?.sol.amount;

  return (
    <main className="page">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <span className="eyebrow-dot" />
            Simple checkout for your business
          </span>
          <h1 className="title">
            Price in naira.
            <br />
            Get paid in <em>USDC.</em>
          </h1>
          <p className="lede">
            Let customers pay with supported digital tokens. They see the naira price and estimated
            costs before approving; you receive USDC in your wallet.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-primary" to="/dashboard">
              Create a checkout link <ArrowUpRight size={17} />
            </Link>
            <Link className="btn btn-ghost" to="/pay/demo">
              <Play size={15} /> Try a sample payment
            </Link>
          </div>
          <div className="hero-trust">
            <span>
              <ShieldCheck size={15} /> Checked before every payment
            </span>
            <span>
              <Wallet size={15} /> Phantom · Solflare · Backpack
            </span>
            <span>
              <LockKeyhole size={15} /> Non-custodial
            </span>
          </div>
        </div>

        <div className="hero-visual">
          <div className="receipt-shadow" aria-hidden="true" />
          <div className="paycard">
            <div className="paycard-head">
              <div className="merchant-avatar">AK</div>
              <div style={{ flex: 1 }}>
                <div className="merchant-name">Amara's Kitchen</div>
                <div className="tiny muted">Catering deposit · 30 guests</div>
              </div>
              <span className="live-pill">
                <span className="live-dot" /> EXAMPLE
              </span>
            </div>

            <div className="paycard-amount">
              <div className="amount-label">Amount due</div>
              <div className="amount-serif"><NairaAmount value={EXAMPLE_NGN} /></div>
              <div className="small muted">
                {usdAmount !== undefined && rate !== undefined
                  ? `≈ ${usd(usdAmount)} at ₦${rate.toLocaleString("en-NG", { maximumFractionDigits: 2 })}/$1 · indicative`
                  : "Getting a live estimate…"}
              </div>
            </div>

            <div className="swap-visual">
              <div className="swap-side">
                <TokenAvatar image={SOL_ICON} symbol="SOL" size={34} />
                <div>
                  <div className="swap-label">They pay</div>
                  <div className="swap-amount">{solAmount !== undefined ? `${tokenAmount(solAmount, 4)} SOL` : "Live quote at checkout"}</div>
                </div>
              </div>
              <div className="swap-arrow">
                <ArrowRight size={15} />
              </div>
              <div className="swap-side" style={{ justifyContent: "flex-end" }}>
                <div style={{ textAlign: "right" }}>
                  <div className="swap-label">You receive</div>
                  <div className="swap-amount">{usdAmount !== undefined ? usd(usdAmount) : "—"}</div>
                  <div className="tiny muted">USDC</div>
                </div>
                <TokenAvatar image={USDC_ICON} symbol="USDC" size={34} />
              </div>
            </div>

            <div className="paycard-checks">
              <div>
                <Check size={13} strokeWidth={3} /> Price shown before approval
              </div>
              <div>
                <Check size={13} strokeWidth={3} /> Fees shown upfront
              </div>
            </div>

            <Link className="btn btn-primary btn-block" to="/pay/demo">
              Pay {naira(EXAMPLE_NGN)}
            </Link>
            <div className="paycard-foot">
              <span>
                <Clock3 size={12} /> Quote refreshes at checkout
              </span>
              <span>Indicative quote</span>
            </div>
          </div>

        </div>
      </section>

      <section className="problem-strip">
        <div>
          <span className="eyebrow">The gap</span>
          <h2 className="section-title">
            Your price stays in naira.
            <br />
            They pay with what they hold.
          </h2>
        </div>
        <div className="problem-copy">
          <p>
            A customer may have crypto while a local business prices in naira. Asking them to
            convert first adds steps, confusion and another chance for the price to move.
          </p>
          <p>
            NairaLink keeps the price in naira, quotes a supported token at checkout and settles
            USDC to the merchant's wallet.
          </p>
        </div>
      </section>

      <section className="flow-section" id="how">
        <div className="section-head">
          <span className="eyebrow">How it works</span>
          <h2 className="section-title">Three steps to get paid.</h2>
        </div>
        <div className="flow-grid">
          <article className="flow-card">
            <div className="flow-number">01</div>
            <div className="flow-icon"><Link2 size={20} /></div>
            <h3>Create a naira link</h3>
            <p>
              Enter an amount in naira and what it's for. Share the link on WhatsApp or show its QR.
            </p>
            <div className="mini-link">
              <span>nairalink.ng/pay/inv_8f3a</span>
              <ArrowUpRight size={14} />
            </div>
          </article>
          <article className="flow-card">
            <div className="flow-number">02</div>
            <div className="flow-icon"><Gauge size={20} /></div>
            <h3>They review the quote</h3>
            <p>The checkout shows the token amount and estimated fees before the customer approves.</p>
            <div className="mini-meter">
              <span>Amount, fees and impact</span>
              <span className="safe">Before approval</span>
              <div className="meter"><i style={{ width: "72%" }} /></div>
            </div>
          </article>
          <article className="flow-card">
            <div className="flow-number">03</div>
            <div className="flow-icon"><Zap size={20} /></div>
            <h3>You receive USDC</h3>
            <p>
              Payment converts to USDC and goes straight to your wallet. NairaLink never holds the
              funds.
            </p>
            <div className="mini-settle">
              <TokenAvatar image={USDC_ICON} symbol="USDC" size={30} />
              <div>
                <div style={{ fontWeight: 700 }}>{usdAmount !== undefined ? `${usd(usdAmount)} USDC` : "USDC"}</div>
                <div className="tiny muted">Example estimate · direct to wallet</div>
              </div>
              <BadgeCheck size={20} color="var(--green)" />
            </div>
          </article>
        </div>
      </section>

      <section className="merchant-section">
        <div className="merchant-copy">
          <span className="eyebrow">For merchants</span>
          <h2 className="section-title">
            Dollar settlement without a dollar account.
          </h2>
          <p className="lede">
            Price in naira and receive USDC directly to your wallet. Customers see the amount,
            token quote and estimated fees before they approve.
          </p>
          <ul className="feature-list">
            <li><Check size={16} /> Share a link or QR — no app install</li>
            <li><Check size={16} /> Show estimated fees before approval</li>
            <li><Check size={16} /> Share a receipt with the final rate</li>
            <li><Check size={16} /> Works with supported wallets</li>
          </ul>
          <Link className="btn btn-primary" to="/dashboard">
            <Store size={16} /> Open your store
          </Link>
        </div>
        <div className="merchant-panel">
          <div className="merchant-panel-head">
            <div>
              <div className="tiny muted">Payment flow · example</div>
              <div className="panel-amount">₦35,000</div>
              <div className="tiny muted">Example · final quote shown at checkout</div>
            </div>
            <span className="chip chip-green">Illustration</span>
          </div>
          <div className="panel-rows">
            {[
              { note: "Price set by merchant", value: "₦35,000", detail: "Amount stays in naira" },
              { note: "Customer reviews", value: "Token + fees", detail: "Shown before approval" },
              { note: "Merchant receives", value: "USDC", detail: "Sent to merchant wallet" }
            ].map((row) => (
              <div className="panel-row" key={row.note}>
                <div className="panel-icon"><Check size={14} strokeWidth={3} /></div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{row.note}</div>
                  <div className="tiny muted">{row.detail}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontWeight: 650, fontSize: 14 }}>{row.value}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="panel-foot">
            <ShieldCheck size={14} /> Settlement goes to the merchant's wallet.
          </div>
        </div>
      </section>

      <section className="faq-section">
        <div className="section-head">
          <span className="eyebrow">Straight answers</span>
          <h2 className="section-title">Questions merchants ask.</h2>
        </div>
        <div className="faq-grid">
          {[
            {
              q: "Do you hold my money?",
              a: "No. Payment goes directly to the wallet you set. NairaLink helps prepare and verify the transaction but never holds your funds.",
            },
            {
              q: "What if the price moves?",
              a: "Each quote is locked for 90 seconds. If the market moves beyond a 1% buffer, the payer is asked to review a fresh quote instead of silently overpaying.",
            },
            {
              q: "What does it cost?",
              a: "The quote shows estimated pool and network fees before you approve. Review each payment's final quote; prices and fees can change.",
            },
            {
              q: "Which tokens work?",
              a: "The checkout lists tokens with a current price and enough trading liquidity. You will see which options are available before you approve.",
            },
            {
              q: "Is this real money?",
              a: "The sample payment uses live market data but simulates settlement, so no funds move. A real payment needs a connected wallet and your approval for each transaction.",
            },
          ].map((item) => (
            <details className="faq-item" key={item.q}>
              <summary>
                {item.q}
                <span>+</span>
              </summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="closing-cta">
        <div>
          <span className="eyebrow">Ready when you are</span>
          <h2 className="section-title">Take your first payment in USDC.</h2>
          <p className="muted" style={{ maxWidth: 520 }}>
            Create a link, share it, and let your customer review the token quote before paying.
          </p>
        </div>
        <div className="closing-actions">
          <Link className="btn btn-accent" to="/dashboard">
            Create a link <ArrowRight size={16} />
          </Link>
          <Link className="btn btn-ghost" to="/pay/demo">
            <Play size={15} /> See a sample payment
          </Link>
        </div>
      </section>
    </main>
  );
}
