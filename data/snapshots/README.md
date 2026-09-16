# Snapshot provenance

Collected and reviewed on **2026-09-15**. This directory is a bounded, versioned snapshot; the product never performs uncontrolled live job search.

## Verified opportunity records

- 13 trade rows were transcribed from DRDL/DRDO advertisement **DRDL ITI Apprentices 2026–27**, published 2026-01-15. Each row represents one trade explicitly named in the official notice.
- 7 trade rows were transcribed from GTRE/DRDO advertisement **GTRE/APP-TRG/2026-27/HRD-026**, published 2026-05-12. Vacancy counts, NCVT qualification, minimum age, walk-in date, and the objective conditions come from that notice.
- These are genuine historical advertisement snapshots, not claims that an application is still open today. `is_active_in_snapshot=true` means the row was active on its own `snapshot_date`; `closing_on` is always shown to the user.
- `source_id_kind=advertisement_trade` means the stable ID combines the official advertisement reference and trade. It is not presented as a portal-generated listing ID.

## Verified course records

Ten local Electrician/Fitter training rows were manually curated from official NCVT MIS institute detail pages for Bhopal and Sehore. They confirm the provider, affiliated NSQF trade, and published two-year duration. Fees and admissions are deliberately blank because the current source did not verify them; candidates must confirm current availability with the institute.

## Demo fixtures

Rows with `record_kind=demo` are fictional and exist only to keep the 90-second credential-free judge journey stable. Their employer names begin with `PS-4 Demo`, their source IDs begin with `DEMO`, and the UI labels them **Demo fixture — not an external opening**. Demo rows are never counted as verified records in `/api/health`.

No employer, salary, URL, qualification, or course is labelled verified unless it was present in the cited official source. Source portals can change or remove notices after collection, so users must confirm current status before acting.
