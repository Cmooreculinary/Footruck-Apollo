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
