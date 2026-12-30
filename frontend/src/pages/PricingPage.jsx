import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { ask } from "@/components/Ask";
import PageShell, { cardClass, primaryButton, secondaryButton } from "@/components/PageShell";
import SupportLink from "@/components/SupportLink";
import { useAuth } from "@/contexts/AuthContext";
import { useWallet, walletChanged } from "@/hooks/useWallet";
import { apiClient } from "@/lib/api";
import { signInPath } from "@/lib/nextPath.mjs";
import { canBuyYear, endDate } from "@/lib/timeLeft.mjs";

const EVERYTHING = [
  "Every planning tool and truck upgrade",
  "Your own real budget, with loan payments",
  "A business plan to print or save for a lender",
  "Up to 10 trucks",
];

// What each offer is, in words that stay true whether or not it can be bought yet.
const offers = (selling, accounts) => [
  selling ? {
    id: "free",
    name: "Free for 24 hours",
    text: "Try all of it. The 24 hours start when you make your account.",
    features: [...EVERYTHING, "1 review from the simulated chef panel", "No card needed"],
  } : {
    id: "free",
    name: "Free",
    text: "Plan your truck without spending a cent.",
    features: [
      "10,000 in practice money to spend on truck upgrades",
      "The planning tools, except the real budget and business plan and the chef panel reviews",
      "No account needed",
      accounts ? "One truck, saved on this device or in your account" : "One truck, saved on this device",
    ],
  },
  {
    id: "year",
    name: "One year",
    text: selling ? "Everything, for a full year. One payment, and it does not renew." : "Will open everything for a full year with one payment that does not renew.",
    features: [...EVERYTHING, "10 reviews from the simulated chef panel: made-up characters, written by AI"],
  },
];

const questions = (selling) => [
  ["Will my card be charged again?", selling ? "No. You pay once for one year. If you want another year, you come back and buy it yourself." : "There is nothing to buy on this page yet. When there is, it will be one payment that does not renew."],
  ...(selling ? [["What happens when my time runs out?", "Your work stays in your account. You can still see it and download it. To change it, buy a year."]]
    : [["Will it stay free?", "For now, yes. When selling starts, you will get everything free for 24 hours, then pay once for a year. You will always be able to download your work."],
      ["What is practice money?", "Pretend money for planning. It has no cash value, and you cannot buy it, sell it, or cash it out."]]),
  ["Will the business plan get me a loan?", "No one can promise that. It puts your own numbers into a clear document. The lender decides."],
  ["Can I take my work with me?", "Yes. The Account page lets you download a copy of your work, or erase it."],
];

const formatPrice = (cents) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0 });
const formatDate = (value) => {
  const date = new Date(value);
  return value && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(undefined, { dateStyle: "long" }) : "the end of your paid month";
};

// Monthly plans are no longer offered. Anyone who still has one can see it and stop it here.
const MonthlyPlan = () => {
  const [plan, setPlan] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    apiClient.getSubscriptionStatus().then((result) => setPlan(result.subscription)).catch(() => setFailed(true));
  }, []);

  const cancel = async () => {
    if (!await ask({ title: "Stop your plan?", text: "It will not renew. You keep the time you have already paid for.", yes: "Stop it", no: "Keep my plan" })) return;
    try {
      const result = await apiClient.cancelSubscription();
      setPlan({ ...plan, ...result });
      toast.success(result.message, { description: "Your card will not be charged again.", duration: 8000 });
    } catch (error) {
      toast.error("Not cancelled", { description: error.message, duration: 10000 });
    }
  };

  if (failed) return <p role="alert" className="text-sm text-amber-300">We could not check for a monthly plan on your account. Reload the page to try again.</p>;
  if (!["active", "past_due"].includes(plan?.status)) return null;
  return (
    <section className={cardClass} data-testid="monthly-plan">
      <h2 className="font-heading text-xl font-bold">Your monthly plan</h2>
      {plan.status === "past_due" && <p role="status" className="mt-2 text-red-400">Your last payment did not go through.</p>}
      {plan.cancel_at_period_end ? (
        <p role="status" className="mt-2 text-zinc-300" data-testid="plan-ending">Will not renew. You have access until {formatDate(plan.current_period_end)}.</p>
      ) : (
        <>
          <p className="mt-2 text-zinc-300">We no longer sell monthly plans. Yours renews until you cancel it.</p>
          <button type="button" className={`${secondaryButton} mt-4`} onClick={cancel} data-testid="cancel-subscription-btn">Cancel my monthly plan</button>
        </>
      )}
    </section>
  );
};

const PricingPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isAuthenticated, loading, service } = useAuth();
  const selling = service.shop;
  const { wallet } = useWallet();
  const [shop, setShop] = useState(null);
  const [busy, setBusy] = useState("");
  const purchase = searchParams.get("purchase");

  // The browser's Back button can bring this page back exactly as it was left, with the button still busy.
  useEffect(() => {
    const wake = (event) => { if (event.persisted) setBusy(""); };
    window.addEventListener("pageshow", wake);
    return () => window.removeEventListener("pageshow", wake);
  }, []);

  useEffect(() => { apiClient.getShop().then(setShop).catch(() => setShop({ items: [] })); }, []);

  // Back from the payment page: Stripe's confirmation can take a few seconds.
  useEffect(() => {
    if (!purchase || !isAuthenticated) return undefined;
    let timer;
    let active = true;
    const check = async (triesLeft) => {
      try {
        const result = await apiClient.getPurchase(purchase);
        if (!active) return;
        if (result.status === "paid") {
          toast.success("Payment received", { description: `${result.item} is on your account.` });
          walletChanged();
          navigate("/pricing", { replace: true });
          return;
        }
      } catch { /* Try again below. */ }
      if (!active) return;
      if (triesLeft) timer = setTimeout(() => check(triesLeft - 1), 2000);
      else toast.info("Still confirming your payment", { description: "It will show on this page once the payment service confirms it. Do not pay twice.", duration: 15000 });
    };
    check(8);
    return () => { active = false; clearTimeout(timer); };
  }, [purchase, isAuthenticated, navigate]);

  const buy = async (itemId) => {
    if (!isAuthenticated) {
      navigate(signInPath("/pricing", true));
      return;
    }
    setBusy(itemId);
    try {
      window.location.href = (await apiClient.checkoutItem(itemId)).url;
    } catch (error) {
      toast.error("Checkout did not open", { description: error.message });
      setBusy("");
    }
  };

  const itemFor = (id) => (selling ? shop?.items.find((candidate) => candidate.id === id) : undefined);

  const offerAction = (offer) => {
    if (offer.id === "free") {
      if (selling && wallet?.plan === "year") return null;
      if (selling && wallet?.plan === "ended") return <p className="text-sm font-semibold text-zinc-300">Your free time has ended</p>;
      return <Link to="/dashboard" className={selling && user ? secondaryButton : primaryButton} data-testid="start-free">{selling && !user ? "Start my 24 hours" : "Start planning"}</Link>;
    }
    if (wallet?.plan === "year" && !canBuyYear(wallet)) return <p className="text-sm font-semibold text-emerald-300" data-testid="has-year">Paid until {endDate(wallet.until)}</p>;
    const item = itemFor(offer.id);
    if (!item) {
      const waiting = loading || (selling && !shop);
      return <p className="text-sm font-semibold text-zinc-300">{waiting ? "Loading…" : "Coming soon"}</p>;
    }
    return (
      <button type="button" className={primaryButton} disabled={Boolean(busy)} onClick={() => buy(offer.id)} data-testid={`buy-${offer.id}`}>
        {busy === offer.id ? "Opening checkout…" : `${wallet?.plan === "year" ? "Add another year" : "Buy a year"} for ${formatPrice(item.price_cents)}`}
      </button>
    );
  };

  return (
    <PageShell
      title="Pricing" path="/pricing" wide
      heading={selling ? "Try it free for 24 hours. Then pay once for a year." : "Start free."}
      intro={selling ? "No card needed to start, and nothing renews by itself." : "No card and no account needed to start. More is coming soon."}
    >
      {user && <MonthlyPlan />}
      <div className="grid gap-5 lg:grid-cols-2">
        {offers(selling, service.accounts).map((offer) => {
          const item = itemFor(offer.id);
          return (
            <section key={offer.id} className={`${cardClass} flex flex-col`} data-testid={`offer-${offer.id}`}>
              <h2 className="font-heading text-2xl font-bold">{offer.name}</h2>
              {offer.id === "free" && <p className="mt-1 text-2xl font-bold">$0</p>}
              {item && <p className="mt-1"><span className="text-2xl font-bold">{formatPrice(item.price_cents)}</span> <span className="text-sm text-zinc-400">for one year, one payment, USD, plus any sales tax</span></p>}
              <p className="mt-2 text-zinc-400">{offer.text}</p>
              <ul className="my-5 flex-1 space-y-2 text-sm">
                {offer.features.map((feature) => (
                  <li key={feature} className="flex gap-2 text-zinc-300"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F4793B]" />{feature}</li>
                ))}
              </ul>
              {offerAction(offer)}
            </section>
          );
        })}
      </div>
      <section className={cardClass}>
        <h2 className="font-heading text-xl font-bold">Questions</h2>
        <dl className="mt-3 space-y-4">
          {questions(selling).map(([question, answer]) => (
            <div key={question}><dt className="font-semibold">{question}</dt><dd className="mt-1 text-sm text-zinc-400">{answer}</dd></div>
          ))}
        </dl>
        <p className="mt-5 text-sm text-zinc-400">Questions about a payment? <SupportLink className="underline" /></p>
      </section>
    </PageShell>
  );
};

export default PricingPage;
