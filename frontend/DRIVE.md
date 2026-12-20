# Apollo PH buyer simulation

Run `python build_studio.py` in frontend, then open Apollo-PH.html in a browser. The export embeds all eight vehicles, fonts and the current kitchen catalog. Browser storage is device-local and may be unavailable for downloaded files. Print a copy of your work. No customer information is posted to a backend.

To refresh listed new products and ECB rates, run `python refresh_prices.py`, review changes and rebuild. Check supplier access terms before running. Failures retain marked observations. Used offers require manual rechecking. Distances approximate city or meetup centers. Online prices do not establish import eligibility. Quotes and completed checks are user declarations.

The three-month reserve, 36-month recovery limit and 1.25 coverage ratio are illustrative filters. The model treats startup cash as equity outlay and debt service as a monthly payment. It does not project changing amortization or verify approvals. A passing result warrants independent review.

For regression tests install Python Playwright and Chromium, then run `python test_drive.py`. Set CHROMIUM_PATH to use a local browser binary. Tests use the bundled catalog fixture. The Vite kitchen builder link opens the catalog with layout item names. It does not synchronize the visual floor plan with the standalone simulation.
