import { createPdf } from "./base.js";
import {
  BILLS, analyzeValue, answerFor, billsTotal, cardFee, isYearly, monthlyOf, notCounted, plateCost, stillExample,
} from "../breakEven.mjs";
import { formatMoney } from "../numbers.mjs";

/** One page: the answer, what went into it, and what it leaves out. */
export const breakEvenPdf = async (value, name, options = {}) => {
  const doc = await createPdf({ title: "Break-Even", subtitle: name, ...options });
  const answer = answerFor(value);
  const result = analyzeValue(value);
  const examples = stillExample(value);
  const mark = (key) => (value.examples?.[key] ? " (example)" : "");

  doc.text(answer.headline, { size: 16, bold: true, after: 4 });
  answer.detail.forEach((line) => doc.text(line, { after: 2 }));
  if (examples.length) doc.text("Lines marked (example) are made-up numbers, not yours.", { bold: true });

  doc.section("One plate");
  doc.text(`Price ${formatMoney(value.price)}${mark("price")}  ·  Food ${formatMoney(value.food)}${mark("food")}  ·  Packaging ${formatMoney(value.packaging ?? 0)}${mark("packaging")}  ·  Card fee ${formatMoney(cardFee(value))}, ${value.fee ?? 0}% of the price${mark("fee")}`, { after: 2 });
  doc.keyValue("You keep from each plate", formatMoney(plateCost(value) === null ? null : result.contributionMargin), { bold: true });

  doc.section("Monthly bills");
  const bills = value.mode === "total" ? [] : value.bills
    .filter((bill) => bill.amount !== null)
    .map((bill) => {
      const label = BILLS.find((item) => item.id === bill.id)?.label ?? bill.label;
      const note = isYearly(bill) ? ` (${formatMoney(bill.amount)} a year)` : "";
      return [`${label}${note}${mark(`bill:${bill.id}`)}`, formatMoney(monthlyOf(bill))];
    });
  if (bills.length) {
    // Two bills to a row keeps the report on one page.
    const half = Math.ceil(bills.length / 2);
    const side = [{ header: "Bill", width: 2.6 }, { header: "A month", width: 1.2, align: "right" }];
    doc.table({
      columns: [...side, ...side],
      rows: bills.slice(0, half).map((bill, index) => [...bill, ...(bills[half + index] ?? [])]),
    });
  }
  doc.keyValue(`Total a month${mark("total")}`, formatMoney(billsTotal(value)), { bold: true });

  doc.section("Your month");
  doc.text(`Open ${value.days ?? "—"} days${mark("days")}  ·  ${value.customers ?? "—"} customers a day, one plate each${mark("customers")}`, { after: 2 });
  if (value.customers && value.days && plateCost(value) !== null) {
    doc.keyValue(`Money from ${result.projectedSales.toLocaleString("en-US")} ${result.projectedSales === 1 ? "plate" : "plates"}`, formatMoney(result.totalRevenue));
    doc.keyValue("What those plates cost you", formatMoney(result.foodCost));
    doc.keyValue("Left after these bills", formatMoney(result.netProfit), { bold: true });
  }

  doc.space(8).text(`Not counted: ${notCounted(value).join("; ")}.`, { bold: true });
  return doc;
};
