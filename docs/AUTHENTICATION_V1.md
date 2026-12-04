

\# Khaji Pakhsh — Authentication \& Authorization V1



\## 1. Status



Implementation and local integration completed.

Validation date: 2026-12-04.



Production deployment has not yet been performed.



\## 2. Git References



\- Development branch: feature/backend-v1

\- POC branch: poc/auth-compatibility

\- Database foundation commit: 81a1560

\- Validated POC commit: f4216c6

\- Backend integration commit: bc072d2



\## 3. Architecture



\- Modular Monolith

\- Next.js App Router

\- Node.js runtime

\- PostgreSQL 16

\- Drizzle ORM

\- Better Auth 1.7.29

\- Better Auth Drizzle Adapter 1.7.29

\- Argon2 0.45.2

\- Database-backed authentication sessions

\- Role-Based Access Control (RBAC)

\- Persistent database-backed rate limiting



Planned deployment: VPS, Docker and Nginx.



\## 4. Authentication Policy



\- Administrator-only authentication

\- Public registration disabled

\- Email and password authentication

\- Minimum password length: 15 characters

\- Maximum password length: 128 characters

\- Password hashing: Argon2id

\- Argon2 memory cost: 65536 KiB

\- Argon2 time cost: 3

\- Argon2 parallelism: 1

\- Disabled administrators cannot create new sessions

\- MFA is not included in the approved V1 scope



\## 5. Session Policy



\- Absolute session lifetime: 8 hours

\- Idle session timeout: 30 minutes

\- Session refresh disabled

\- Session cookie cache disabled

\- HttpOnly cookies

\- Secure cookies in production

\- SameSite=Lax

\- Trusted origin validation

\- Server-side session revocation

\- Database-backed logout



Administrative requests must use the centralized

authorization layer to enforce idle timeout,

account status and current permissions.



\## 6. Authorization



Authorization is implemented in:



src/lib/admin-access.ts



Available functions:



\- getAdminPrincipal()

\- requireAdmin()

\- requirePermission()



Permission checks must be enforced server-side.



Hiding UI elements is not a substitute for authorization.



RBAC foundation:



\- Roles: 5

\- Permissions: 23

\- Role-permission assignments: 55



Roles:



\- super\_admin

\- catalog\_manager

\- content\_editor

\- price\_manager

\- seo\_editor



The Super Admin role has all 23 permissions.



\## 7. Authentication API



Allowed public authentication endpoints:



\- POST /api/auth/sign-in/email

\- POST /api/auth/sign-out



All other authentication endpoints are blocked

by the application route allowlist.



The internal Better Auth session API remains available

to the server-side authorization layer.



The administrative UI must use protected server-side

session and authorization mechanisms.



\## 8. Rate Limiting



Storage: PostgreSQL



Policies:



\- Login: 5 requests per 60 seconds

\- Logout: 20 requests per 60 seconds

\- Default: 100 requests per 60 seconds



Requests exceeding the configured limit receive HTTP 429.



Production client IP header: X-Real-IP



The production reverse proxy must overwrite this header.

Direct public access to the application port must be blocked.



Rate limit persistence and enforcement after a real

application restart have been successfully validated.



\## 9. Database



Main local development database:



\- Database: khaji\_test

\- Container: khaji-pg-test

\- Host port: 55432



Final database structure:



\- Tables: 34

\- Foreign keys: 55

\- Check constraints: 68

\- Triggers: 17

\- Roles: 5

\- Permissions: 23

\- Role-permission assignments: 55

\- Applied migrations: 6



Authentication-related tables:



\- admin\_users

\- auth\_accounts

\- auth\_sessions

\- auth\_verifications

\- auth\_rate\_limits

\- admin\_user\_roles

\- roles

\- permissions

\- role\_permissions



Authentication migrations:



\- 0003\_auth-foundation.sql

\- 0004\_fix-navigation-parent-constraint.sql

\- 0005\_auth-rate-limit.sql



Migration 0004 corrects the historical navigation

parent-child foreign key column ordering.



Historical migrations must not be rewritten.



The original three migration hashes were verified

against the main development database and matched

the current SQL files exactly.



Both fresh database installation and existing

database upgrade have been successfully validated.



\## 10. Environment Variables



Required server-side environment variables:



\- DATABASE\_URL

\- BETTER\_AUTH\_SECRET

\- BETTER\_AUTH\_URL



Local development origin:



http://localhost:3000



Production must use the actual HTTPS origin and

a securely generated environment-specific secret.



Environment files, credentials, password hashes,

session tokens and database backups must not be committed.



\## 11. Implementation Files



\- src/lib/auth.ts

\- src/lib/admin-access.ts

\- src/app/api/auth/\[...all]/route.ts

\- src/db/schema/auth.ts

\- src/db/schema/admin.ts

\- src/db/schema/index.ts

\- src/db/relations.ts

\- drizzle/migrations/

\- package.json

\- package-lock.json



\## 12. Validation Results



\- Authentication compatibility: PASS

\- Password hashing and verification: PASS

\- Session security: PASS

\- RBAC authorization: PASS

\- HTTP authentication security: 15/15 PASS

\- Persistent rate limiting: 11/11 PASS

\- API endpoint hardening: 6/6 PASS

\- HTTP security regression: 15/15 PASS

\- Production validation: 12/12 PASS

\- Main database integration: 9/9 PASS

\- Super Admin bootstrap: 10/10 PASS

\- Main environment smoke test: 5/5 PASS

\- TypeScript: PASS

\- Production build: PASS

\- npm audit: 0 reported vulnerabilities at validation time



\## 13. Main Environment Integration



The validated POC implementation was selectively

committed and cherry-picked into feature/backend-v1.



Temporary test routes, POC scripts, environment files

and backup files were excluded from the integration commit.



A full database archive was created before migration.



Archive readability was verified.

A complete recovery drill has not been performed.



The first active Super Admin was created successfully

in the main development database.



The account has one credential account and all

23 Super Admin permissions.



Real login and logout were successfully verified.

The test session was removed from the database.



\## 14. Outstanding Production Requirements



The following items remain open:



\- Real HTTPS deployment validation

\- Nginx trusted client IP configuration

\- Reverse proxy rate limiting

\- Scheduled cleanup of stale rate limit counters

\- Production administrator bootstrap procedure

\- Administrator password change and recovery workflow

\- Administrator management and account deactivation

\- Transactional handling of concurrent login and deactivation

\- Security event auditing and log sanitization review

\- Additional account-based abuse protection if required

\- Backup recovery drill

\- Deployment environment security validation



The current implementation is validated for local

development and production-mode testing.



This is not a claim that the complete application

has been deployed or independently security audited.



\## 15. Next Development Phase



Admin Management and Dashboard:



1\. Administrator login page

2\. Protected administrative layout

3\. Permission-based sidebar and navigation

4\. Dashboard overview

5\. Administrator management

6\. Role and permission management

7\. Audit logging

8\. Categories and brands

9\. Product management

10\. Price management and bulk import

11\. CMS and page builder

12\. SEO management



All protected administrative APIs must use the

centralized authorization layer.



