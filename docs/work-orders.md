# Work orders

Bigger jobs found by the December 30, 2026 safety check. Nothing here is built. Each one needs a "go" first.

1. **Fair share of the AI chef panel.** Do this before adding an AI key. The app stops at 100 reviews a day for
   everyone together, so a few people could use up the whole day. Build: a limit on new accounts from one place, and
   some reviews held back for paying owners.
   Done when: one person cannot use up the day.
2. **Permit renewals.** An approved permit never comes due again, so nothing warns the owner before it runs out.
   Build: a renewal date on each approved permit, shown on Home when it is near.
   Done when: a permit that runs out in 30 days shows up without opening the Permits page.
3. **A review cut off by a restart.** If the server stops during an AI review, the owner loses that credit.
   Build: note the review as started, and give the credit back when it never finished.
4. **Warning before the disk is full.** The server now refuses saves while there is still room to delete, and says so in
   its log and at `/api/` (`storage_ok`). Nobody is told. Build: one alert to the owner.
5. **First real backup.** The backup tool is tested here, not on Fly. Run the README steps once, on the day the
   server is switched on and before any customer is invited.
6. **Damaged work on a phone.** If one saved item is damaged, a page can fail to open. Build: skip that item, say so, and
   keep the rest.
7. **Card fees on tax and tips.** The break-even tool counts the fee on the menu price only. Real card companies charge
   it on tax and tips too, so the true cost is a little higher. Add a line that says so.

## Second pass, December 30, 2026

More jobs, found by a second pair of eyes on main at 6d8388b. Nothing here is built. Each line says how it was
checked: RUN (on a local server or in a phone-size browser), READ (in the code), or SOURCE NOT OPENED.
This file is public, so the steps to misuse a gap are left out. Ask Claude for them.

**Server safety** (first written as "before the server is switched on")

Update, December 31, 2026: the server is on. It was deployed on December 30 and again on December 31, and the
preview address sends `/api` to it (RUN: read-only requests to the preview). The shop is off. So 8 to 12 wait for
the shop: do them before `SHOP_ENABLED=1`. 13 to 16 apply today.

8. **A restore forgets purchases.** RUN. A backup made before a customer pays knows nothing about that payment.
   After a restore the customer is back on the free day, and the app cannot find the purchase even when Stripe
   sends its report again. Stripe keeps the money. The README now says to refund those payments.
   Build: a way for the owner to give a year back by hand from a Stripe payment.
   Done when: a restored server can give back a year bought after the backup.
9. **The free day can be had twice.** RUN. The same person can get a second free day.
   Build: remember that the free day was used.
10. **A refund of a finished year also ends the new year.** RUN. An owner buys a year, later buys a second, and
    the first payment is refunded: the plan drops back to the free day. Chef to decide what should happen,
    then build it.
11. **Two reports from Stripe at the same moment.** RUN, with a pause added by hand. When a lost card dispute and
    the payment report for the same purchase are handled together, the year can stay after the bank took the
    money back. Build: handle one report for a purchase at a time.
12. **Left-over monthly plan.** RUN. Monthly plans are no longer sold, but their code is still there, and an owner
    with an active monthly plan is refused saves once the free day is over. Nobody has a monthly plan, because
    the shop has never been on. Build: remove the monthly code, or count it as paid.
13. **The sign-in lock also stops the real owner.** RUN. After too many wrong passwords the account is locked
    for a while. During that time the right password and the right recovery code are refused too.
    Build: let the right recovery code through, or slow the tries down in place of a lock.
14. **Front door headers.** RUN against the preview on December 30. The site sends one protective header
    (`nosniff`). Build: add the usual set in `edge/worker.js`: no framing by other sites, HTTPS only, a referrer
    rule and a content rule. Try it on the preview first; a wrong content rule shows a blank page.
15. **Close the developer doors.** READ. Before switching on: turn off the server's built-in API explorer pages,
    take the two `localhost` addresses out of the allowed list on Fly, and set the sign-in cookie to `Lax` now
    that the site and the server share one address.
16. **Progress records take impossible numbers.** RUN. The server stores a progress of 250 percent, or of minus 5,
    or a number thousands of digits long. Sizes are capped, so the disk is safe. Build: refuse a percent outside 0 to 100.

**On the phone**

17. **A Safari check on every change.** RUN. The squeezed pop-up fixed in this pass was invisible in Chrome and
    in every test, and showed only in Safari's engine. Build: run the 390 px pop-up check in a Safari-family
    engine in GitHub's checks. Until then Chef's iPhone is the only real Safari test.
18. **"Download a copy" next to the iPhone warning.** READ. Home says an iPhone may erase saved work after about
    a week without a visit. The button that saves a copy is on another page. Build: a link from that line.
19. **Moving to the real address.** READ. Work saved without an account stays at the address it was made at.
    The README now says how to carry it over. Build: a notice at the old address before the move.

**Money**

20. **Versions saved before the rounding fix.** READ. A saved Break-Even version stores its plate count, and Home
    and Launch show the stored count. A version with a half-cent amount (three decimals) keeps the old count
    until it is saved again. Nothing to build. Tell an owner who asks to press Save.
21. **A third decimal in a bill.** RUN: 61 of 20,000 made-up cases, and none of the 1,341 with every amount typed to the cent.
    Typing a bill as 561.056 can move "money left" by one cent after save and reload. Build: round each bill to
    the cent as it is typed.
22. **Price for one unit, fourth digit.** RUN: 2 of 8,000 made-up cases. A pack price that lands on an exact
    half at the fourth digit rounds down (0.90375 shows 0.9037). Build: round it the same way as money.

**Safety words that need an inspector or a fire marshal**

The cooling times, the holding temperatures and the 15 percent waste tank were read in the FDA Food Code 2022 and
match. The generator and propane lines were read against NFPA's food truck checklist. The rules below were not
opened, or the page and the checklist do not say the same thing.

23. **Refueling the generator in Day One practice.** The best answer is to shut it off, let it cool and fill it
    outside in the middle of lunch. NFPA's checklist says refueling only outside operating hours. This pass added
    one sentence to the lesson. Chef to decide if the best answer should be "close first".
24. **"Leaks are checked with the gas off."** NFPA's checklist asks for a leak test with a leak-detecting fluid
    each time a cylinder is changed. Ask a propane company which wording an owner should read.
25. **Hood size.** The Kitchen Builder now says many rules want 6 inches of hood past the gear and to ask the
    installer. SOURCE NOT OPENED (mechanical and fire codes). Ask a hood installer for the rule in Chef's county.
26. **Local numbers.** SOURCE NOT OPENED: the 50 percent waste tank for California, how much propane a city lets
    a truck carry, and any county that asks for hotter holding than 135°F. Also the cards that say the built-in
    generator "runs a full electric kitchen all day" and the rapid-cook oven is "built to run without a hood".
