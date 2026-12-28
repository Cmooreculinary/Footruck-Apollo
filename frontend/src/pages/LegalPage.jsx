import PageShell from "@/components/PageShell";
import SupportLink from "@/components/SupportLink";

// Written to match what the app does today. Update it in the same change as the behavior it describes.
const DOCUMENTS = {
  privacy: {
    title: "Privacy Policy",
    intro: "What Foodtruck Apollo keeps about you, and what you can do about it.",
    sections: [
      ["Who we are", ["Foodtruck Apollo is made by Blue Collar Apps Co. [Business address to be added before launch.]"]],
      ["What we keep", [
        "Your name, email, and a scrambled form of your password and recovery code. We cannot read either one.",
        "The work you save: truck designs, kitchens, recipes, menus, permits, crew plans, training files, budgets, and panel reviews.",
        "A record of what you bought. Card numbers go to Stripe and never reach us.",
      ]],
      ["If you do not make an account", ["Without an account, your work stays in the browser on your own device, and we do not receive it. Clearing your browser erases it."]],
      ["Crew names", ["If you type the names or pay of your crew, you are responsible for having the right to do that. Nicknames work just as well."]],
      ["Who else handles it", [
        "Fly.io runs the server that stores your work. Cloudflare delivers the website.",
        "Stripe sells you the upgrade through its Link service. It takes the payment, adds any sales tax, and receives your email and billing address.",
        "Anthropic runs the AI behind the chef panel. When you ask for a review, it receives your recipes, signature dish, prices, and customer choices. It does not receive your name, email, or payment details, unless you typed them into those fields.",
        "Google supplies letter styles, so it can see your internet address when a page loads.",
      ]],
      ["What we do not do", ["We do not sell your information, show ads, or use advertising trackers."]],
      ["Cookies", ["One cookie keeps you signed in. Your browser also keeps the truck you last opened, and changes you have not saved yet so a reload does not lose them. None of this follows you to other websites."]],
      ["Your choices", [
        "On the Account page you can download everything we hold about you, or delete your account and everything in it.",
        "Deleting is final. Backup copies can last for a short time before they are erased. Stripe keeps its own payment records, as the law requires of it.",
        "Depending on where you live, you may have more rights. Write to us and we will help.",
      ]],
      ["Children", ["Foodtruck Apollo is for adults planning a business. It is not meant for anyone under 18."]],
      ["Changes", ["If we change this policy in a way that matters, we will say so in the app before it takes effect."]],
    ],
  },
  terms: {
    title: "Terms of Use",
    intro: "The rules for using Foodtruck Apollo, in plain words.",
    sections: [
      ["The agreement", ["By making an account you agree to these terms with Blue Collar Apps Co. You must be 18 or older."]],
      ["Planning help, not professional advice", [
        "Foodtruck Apollo helps you plan. It does not give legal, tax, accounting, engineering, or food safety advice.",
        "Prices, sizes, and permit lists in the app are starting points. Get real quotes, and check rules with your local health, fire, and city offices.",
        "Never rely on the app to decide that food is safe, fully cooked, or free of allergens.",
      ]],
      ["The chef panel is simulated", ["An AI writes every review. The chefs on the panel are invented characters. No real chef takes part or endorses your menu, and any likeness to a real person is not intended. Reviews can be wrong, so use your own judgment."]],
      ["Simulated capital", ["Simulated capital is pretend money for planning. It has no cash value. It cannot be bought, sold, traded, given to someone else, or cashed out."]],
      ["Paying", [
        "Panel reviews and Pro are single payments in US dollars. Nothing renews. The full price shows before you pay.",
        "Panel reviews you bought do not expire. If a review fails, you get it back.",
        "Pro lasts as long as we run Foodtruck Apollo. If we ever close it, we will give notice so you can download your work.",
      ]],
      ["Refunds", [
        "[Proposed] Ask within 14 days of paying and we will refund Pro, or a pack of reviews you have not started using. A refund removes what you bought.",
        "Your receipt and card statement will say Link, which is part of Stripe. You can also ask Link for help with a payment or a refund.",
        "This does not take away any refund right the law gives you where you live.",
      ]],
      ["Older monthly plans", ["If you still have a monthly plan, it renews until you cancel it on the Pricing page. You keep the time you have paid for."]],
      ["Your work", ["What you create is yours. You let us store and process it only to run the app for you. Upload only pictures and files you have the right to use."]],
      ["Fair use", ["Do not break the law with the app, try to get into other people's accounts, or overload the service."]],
      ["Limits", ["[To be written by a lawyer: warranty, limit of liability, and which state's law applies.]"]],
    ],
  },
};

const LegalPage = ({ document }) => {
  const { title, intro, sections } = DOCUMENTS[document];
  return (
    <PageShell title={title} intro={intro} path={`/${document}`}>
      <p role="note" className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 text-sm text-amber-200" data-testid="legal-draft">
        Draft. A lawyer has not reviewed this yet, and it is not in force.
      </p>
      {sections.map(([heading, paragraphs]) => (
        <section key={heading}>
          <h2 className="font-heading text-xl font-bold">{heading}</h2>
          {paragraphs.map((paragraph) => <p key={paragraph} className="mt-2 text-zinc-300">{paragraph}</p>)}
        </section>
      ))}
      <section>
        <h2 className="font-heading text-xl font-bold">Contact</h2>
        <SupportLink className="!px-0 underline" />
      </section>
    </PageShell>
  );
};

export default LegalPage;
