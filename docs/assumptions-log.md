# Assumptions & observations log

Record what you **observe** on the live site during the first runs; update tests' oracles to match documented behaviour, not guesses.

| # | Area | Assumption / expected | Observed (date) | Action |
|---|---|---|---|---|
| 1 | API | HTTP status always 200; business status in `responseCode`; JSON body with text/html content-type | Business status is in the body: API-2/4/9 get `responseCode` 405, API-6/8 get 400, API-10 gets 404, all parsed as JSON (run 51607053100, 2026-12-24). HTTP 200 is asserted only on API-1; HTTP status of the error cases and the content-type are not asserted | Client parses body text as JSON whatever the content-type; tests assert `responseCode` |
| 2 | API form encoding | Endpoints accept `application/x-www-form-urlencoded` (Playwright `form:`) | Confirmed: API-5, API-7, API-10 and API-11..14 send `form:` and pass (run 51607053100, 2026-12-24) | None, `form:` kept |
| 3 | Search | Results for "jeans" all contain "jeans" in the name | Confirmed: every UI result (AE-07) and API 5 result (API-5) matches /jeans/i, and UI list equals API list (run 51607053100, 2026-12-24) | None |
| 4 | Zero-result search (API 5) | 200 with empty `products` list | Confirmed: `responseCode` 200 and `products: []` (API-5 negative); UI shows 0 cards (AE-08) (run 51607053100, 2026-12-24) | None |
| 5 | Cart quantity | No documented maximum; qty 25 accepted | Qty 25 kept in cart (CI run 50247500325, 2026-12-18) | None |
| 6 | Invoice | Text file containing customer name and amount | Plain text: "Hi <name>, Your total purchase amount is 500. Thank you" (2026-12-18) | Amount is a whole number with no currency prefix |
| 7 | Ads | Google ad/vignette hosts blocked to remove noise | Policy, not an observation: requests to the listed ad hosts are aborted by the `page` fixture. No test in run 51607053100, 2026-12-24 failed on an ad overlay. Not verified what the site shows with ads allowed | Keep; documented in architecture as noise removal, not an anti-bot bypass |
| 8 | Consent banner | May appear by region; auto-dismissed by locator handler | Not observed: no consent banner seen in the CI evidence reviewed (GitHub-hosted runners). Handler is untested against a real banner | Keep handler; it does nothing when the banner is absent |
| 9 | Brand sidebar | Brand names rendered uppercase via CSS; tests read textContent | Confirmed for textContent: sidebar `textContent` (count removed) equals the API 3 brand names in their original case (AE-24 brands) (run 51607053100, 2026-12-24). The CSS uppercase itself was not checked | None |
| 10 | Category ids | Sidebar panels have ids `Women`, `Men`, `Kids` | `#Women` and `#Men` confirmed: AE-09 opens Women > Dress and Men > Tshirts through them (run 51607053100, 2026-12-24). `#Kids` not exercised | None |
| 11 | Price format | Prices shown as `Rs. <amount>` | `Rs. 500`, `Rs. 2000`; old parser read the `Rs.` dot as a decimal point (0.5) (2026-12-18) | Fixed `parsePrice` in `src/utils/money.ts`; see prompt-log #1 |
| 12 | Bot check | Site reachable by automated browsers | Local runs held on "Please wait while your request is being verified..." for 60s+; normal browser and GitHub Actions get through (2026-12-15). CI runners are also blocked at times: verification page (2026-12-23), HTTP 503 "under heavy load (queue full)" (2026-12-23, 2026-12-24), HTTP 403 with blank pages and empty API bodies (smoke run 51615726528, 2026-12-24) | Run in CI with 1 worker in sequential batches; document and triage blocked runs |
