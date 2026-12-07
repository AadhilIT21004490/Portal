## What

<!-- Title format: "FR-7.3: lock exchange rate on save" -->

Requirements: <!-- FR-x.y, NFR-x.y -->
Phase: <!-- 0 to 10 -->

## Checks

- [ ] Server Actions and Route Handlers check role and record owner on the server (NFR-1.3)
- [ ] Money stays Decimal/string, never a JS number (NFR-5.1)
- [ ] Archive, not delete (NFR-5.3)
- [ ] Dates DD MMM YYYY in Asia/Colombo; money with currency code (NFR-4.4, NFR-5.4)
- [ ] Unit tests for payment maths, status rules or access control touched (NFR-6.3)
- [ ] Prisma migration reviewed (if any)
- [ ] Checked on a 360 px phone width (NFR-4.1)

## Screenshots
