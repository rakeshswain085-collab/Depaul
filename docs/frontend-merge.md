# De-Paul frontend import

The import reads D:/linkdlin/de-paul2/frontend/src. The destination is the current frontend/src. The source project and existing mobile tree were left in place. Driver management, transport routes, live maps, location tracking, driver downloads, related queries and permissions were excluded. Campus contact directions remain.

## Integration decisions

- Preserved De-Paul contact details, the existing sign-in and MFA flow, development compatibility, protected server sessions, leadership editor, public enquiry gateway and operations workspace. The source dashboard shell uses these accounts. Existing site administrators retain the editorial modules. Student administration, website details, social links and visual design require a Super Admin. Restricted ERP staff still use /operations.
- The current ERP user management, staff tasks, emergency controls and advisory worker remain authoritative. The other project's alternate admin identity system, dashboard task manager, automatic AI defense and proxy were not installed alongside them. Source snapshot callbacks and runtime schema creation were removed. Existing middleware remains in place.
- Homepage leadership text comes from the existing leadership editor. Existing published ERP contact fields take precedence over general website details. Campus directions use the school pin. The student dashboard includes exams, books, notices and events.
- No assets, env files or database contents were copied from the other project. The existing public download and image paths are used. No Leaflet packages were added.

## Database and testing

Review backend/supabase/migrations/012_school_portal.sql against staging before enabling portal accounts, website settings, visual design, supplementary security events or PostgreSQL storage fallback. This migration adds the five corresponding tables without installing a second admin system. It does not provision accounts or change existing passwords. Previous ERP and leadership migrations remain separate. The original database must supply public staff, disclosure, exam, image, gallery and admissions tables. Check school_staff category constraints before using the School Leadership category. No production SQL was applied.

Validated Next build, TypeScript, ESLint, login tests and the isolated PGlite migration suite. The test database is synthetic. Local HTTP smoke checks covered the public homepage, admin and student sign-in, protected admin redirects and absent transport routes. Full authenticated workflows with the imported schema, actual file uploads and individual account permissions still require staging verification.
