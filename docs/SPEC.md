# ACL Academy Portal: Requirements and Development Plan

Version 2 · 07 Dec 2026 · Supersedes "ACL Academy Portal: Functional and Non-Functional Requirements" (06 Dec 2026)

This file has three parts:

- **Part A: Requirements.** The functional and non-functional requirements, with every decision ACL has made so far already applied.
- **Part B: Development plan.** The tech stack, architecture, database, phases and tests.
- **Part C: Decisions and open items.** What was decided, and what still needs an answer.

The UI prototype `ACL_Academy_Portal.html` is the reference for screens, layout and workflow. Keep it in the repo at `docs/prototype/ACL_Academy_Portal.html`. Where the prototype and this file disagree, this file wins.

---

## How to use this file in Claude Code

1. Put this file at `docs/SPEC.md` and the prototype at `docs/prototype/ACL_Academy_Portal.html`.
2. Add a `CLAUDE.md` at the repo root that says: "Read `docs/SPEC.md` before any task. Build phase by phase (Part B, section B6). Cite requirement IDs (FR-x.y, NFR-x.y) in commit messages and PR titles. Use the prototype only for layout and workflow; follow Part A when they disagree."
3. Start with Phase 0, then work one phase at a time. A phase is done when its exit check passes and CI is green.

### Rules that apply to every task

- Every Server Action and Route Handler checks the role and the record owner on the server. A check only in the UI or only in middleware is not enough (NFR-1.3).
- Money is `NUMERIC(14,2)` and exchange rates are `NUMERIC(14,6)`. Never use a JavaScript float for money (NFR-5.1).
- Records are archived (soft delete), never removed (NFR-5.3).
- Times are stored in UTC and shown in Asia/Colombo time. Mock interviews also show the candidate's own time zone (NFR-5.4).
- Dates are shown as DD MMM YYYY. Money is shown with its currency code and thousands separators (NFR-4.4).
- Payment maths, status rules and access control have unit tests (NFR-6.3).

---

# Part A: Requirements

## A1. Introduction

The ACL Academy Portal is one web application with two sides:

- an **admin portal**, where ACL runs its courses, students, classes, payments and finance;
- a **student portal**, where each student sees their own classes, payments, reports and notices.

It is built with **Next.js**, **Tailwind CSS**, **Lucide icons** and **PostgreSQL**.

Requirement IDs (FR-x.y, NFR-x.y) are fixed so they can be referenced in tickets. Priority uses MoSCoW: **Must** (needed for the first release), **Should** (important, can follow shortly), **Could** (nice to have).

### A1.1 Scope

- **In scope:** course and batch management; student records; class calendar and materials; multi-currency payments and balances due; student payment uploads; finance (income, expenses, tax); notices; mock interview reports; Advanced QS'ing module assessments; notifications; online registration forms.
- **Out of scope for release 1:** attendance tracking; lifetime-access requests; online card payment gateway; live video classes inside the portal (Microsoft Teams or Zoom links are used); a native mobile app (the web app is mobile responsive).

### A1.2 Courses at launch

| Course | Currency | Grouping | Example groups | Default fee |
| --- | --- | --- | --- | --- |
| QS Practice | LKR | Batches | B11, B12 | LKR 50,000 |
| Advanced QS'ing | LKR | Batches | A3 | LKR 75,000 |
| Applied AI for Quantity Surveyors and Construction Professionals | LKR | Batches | AI-1 | LKR 60,000 |
| Mock Interview Program | SAR | Sessions | Nov 2025 APC, May 2026 APC, Nov 2026 APC | SAR 300 / 550 / 750 for 1 / 2 / 3 mocks |

ACL can add more courses later without code changes. The default fees come from the prototype's sample data; ACL should confirm them.

### A1.3 Users and roles

There are three roles and no others.

| Role | Who | Can do |
| --- | --- | --- |
| Admin (Super admin) | ACL owner and any other ACL admin users | Everything: users, settings, finance and tax, courses, students, classes, payments, notices, reports |
| Student | Enrolled student or Mock Interview candidate | Their own portal only |
| Applicant | Person filling in a registration form | Submit a registration; no login and no account |

Several people can hold the Admin role. Every admin has full rights.

### A1.4 Definitions

- **Batch:** one intake of a course with start and end dates (for example QS Practice B12).
- **Session:** one intake of the Mock Interview Program (for example Nov 2026 APC).
- **Balance due:** the course fee (after any discount) minus confirmed payments. There are no payment plans: a student pays any amount, any number of times (D-7).
- **Locked rate:** the exchange rate to LKR saved with a payment on its payment date and never changed afterwards.
- **Branding:** ACL logo; fonts **Inter** (text), **Plus Jakarta Sans** (headings and key figures) and **JetBrains Mono** (codes); colours **#0F3590** (primary), **#F5925A** (accent), **#F4F1EA** (page background).

## A2. Functional requirements: admin portal

The admin portal opens on a dashboard of course tiles. Each course opens its batches or sessions. Each batch opens a workspace with section tabs:

- **Class courses:** Student details, Classes & slides, Assessments (Advanced QS'ing only), Payments, Notices, Batch settings, Student portal preview.
- **Mock Interview Program:** Candidate details, Interview schedule, Interview reports, Payments, Notices, Session settings.

### A2.1 Authentication and access

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1.1 | Admins and students sign in with email and password. A student who forgets their password can have a reset link sent by email; admins cannot (D-9). | Must |
| FR-1.2 | When ACL approves a registration, the system creates the student account and emails the student their username (their email address) and a way to set their password. See open item O-6 on how the password is set. | Must |
| FR-1.3 | Access is role based (A1.3); a student can see only their own records and their own batch's classes and notices. | Must |
| FR-1.4 | An admin can add, edit and deactivate admin users. | Must |

### A2.2 Dashboard

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-2.1 | Show one tile per course in a distinct colour, with batch/session count, total students, overdue count and the running batch. Tile colours are shades of #0F3590 and #F5925A. | Must |
| FR-2.2 | Show a payments overview box: total fee, paid and outstanding in LKR across all courses, linking to All payments. | Must |
| FR-2.3 | Show a finance summary: income, expenses, profit before tax, tax and profit after tax for the selected year. | Must |
| FR-2.4 | Show alerts: new student payment uploads, new registrations, overdue balances, mock reports pending or overdue, assessment submissions to mark. | Must |
| FR-2.5 | Add a new course: name, code, currency, fee, grouping (batch or session), syllabus, tile colour. | Must |
| FR-2.6 | Show "Coming up": classes and mock interviews in the next 14 days. | Should |
| FR-2.7 | Insights page with charts, filtered by year and course: collection rate by batch, overdue balances by age, registration approval rate, enrolments per month by course, students and income by source, and profit margin by course; Excel export. Added at ACL's request, Jan 2027. | Should |

### A2.3 Courses, batches and sessions

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-3.1 | Inside a course, show summary boxes (batches, total students, total fee, paid, outstanding) and one box per batch/session. | Must |
| FR-3.2 | Each batch box shows code, status, start date, end date, class days and time, total classes and classes completed. | Must |
| FR-3.3 | Create, edit and close a batch or session; set its course fee and fee due date, status (Upcoming, Running, Completed), class days, class time and WhatsApp group link. | Must |
| FR-3.4 | Keep a per-course syllabus (class number and topic) used to pre-fill the class calendar of new batches and to pre-upload class materials. | Must |

### A2.4 Students and candidates

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-4.1 | Student list per batch with name, batch, location, working/studying, email, clickable WhatsApp, total fee, paid, balance, balance due date and status, and a totals row. A "Balance payment reminder" button emails students about due payments; a WhatsApp reminder link with a prefilled message sits beside it. | Must |
| FR-4.2 | Add, edit, move to another batch and deactivate a student; record ID type and number. | Must |
| FR-4.3 | Student profile shows details, payments, a deactivate button, materials, and course-specific tabs (mock interviews or assessments). | Must |
| FR-4.4 | Search and filter students across all courses by name, email, phone or batch. | Should |
| FR-4.5 | Refunded student payments are deducted from totals, and the student details are recorded in a separate Refunds table. | Should |
| FR-4.6 | Export a batch student list to Excel/CSV. | Should |
| FR-4.7 | One student can hold enrolments in several courses. | Must |

### A2.5 Class calendar and materials

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-5.1 | Calendar grouped by month listing Class 01 to Class N with date, time, syllabus topic and status (upcoming, today, completed). | Must |
| FR-5.2 | Each class has a drop box for up to 10 files (PDF, Word, PowerPoint, Excel, images, ZIP), visible to that batch's students once uploaded. Materials can also be pre-uploaded when the course syllabus is created. | Must |
| FR-5.3 | Uploading to an empty class slot creates the class automatically; its date can stay blank until set. | Should |
| FR-5.4 | Reschedule a class (new date/time); students of the batch are notified in the portal and by email. | Must |
| FR-5.5 | One meeting link per class (Microsoft Teams or Zoom), shown to students. | Should |
| FR-5.6 | A class can apply to one batch or to all batches of the course, and has a lecturer name, extra links and notes for students. | Should |

### A2.6 Payments

IDs FR-7.x are kept from version 1 so existing tickets still match.

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-7.1 | Each enrolment owes one course fee (after discount) with a due date. There are no payment plans: the student pays any amount, any number of times (D-7). What is not yet paid is the balance due, shown in a "Due payment" section on the admin student profile and the student portal, with its status: Paid, Part paid, Due or Overdue. | Must |
| FR-7.2 | Record a payment: amount, currency (LKR, SAR, AED, USD, QAR, OMR, KWD, BHD, other), payment date, method, bank name, receipt number, receipt files. | Must |
| FR-7.3 | For a non-LKR payment, store the exchange rate to LKR for the payment date and the LKR value; the rate is locked once saved. Entering a rate on a payment never changes the default rate in Settings. | Must |
| FR-7.4 | Per student, show total course fee, paid and outstanding, a full payment history, and a discount flag when ACL has given a discount. | Must |
| FR-7.5 | A balance still owed after its due date is flagged Overdue. | Must |
| FR-7.6 | All payments page across courses with filters for year, month, course, batch and status; totals in LKR; LKR received by month × course; one card per course with a row per batch. | Must |
| FR-7.7 | Student-uploaded payments appear as Pending and do **not** count as paid. ACL confirms or rejects each with a note; only confirmed payments count towards paid. The student sees pending uploads as "awaiting check". | Must |
| FR-7.8 | Every change to a payment is kept in an audit log (who, when, before, after). | Should |

### A2.7 Finance

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-8.1 | Record expenses with date, category (fixed list of 12, for example Facebook ads, furniture, software, rent), description, amount, currency, course (or General), method and receipt files. | Must |
| FR-8.2 | Income = confirmed student payments in LKR minus refunds. Show income, expenses, profit, tax and profit after tax by year and month, plus expenses by category and profit by course. | Must |
| FR-8.3 | Tax rate is a setting (Sri Lanka income tax rate set by ACL's accountant). Tax is estimated on positive profit only. | Must |
| FR-8.4 | Export finance reports to Excel and PDF. | Should |

### A2.8 Notices

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-9.1 | Post a notice to one batch, one course or all students, with an optional attachment. | Must |
| FR-9.2 | New notices appear in the student portal and can also be emailed. | Should |

### A2.9 Mock Interview Program

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-10.1 | (Merged into FR-12.3.) | – |
| FR-10.2 | Candidate list per session with name, location, email, WhatsApp, number of mocks bought (1, 2 or 3), Mock 1/2/3 dates, report status, total, paid and balance. | Must |
| FR-10.3 | For each mock: date and time, interview type, interviewer, status (Scheduled, Completed, Cancelled, No-show), notes, Microsoft Teams link, up to 10 interview files (brief, questions) and the report file. | Must |
| FR-10.4 | Report status: Sent, Pending (within 3 days after the mock) or Overdue (more than 3 days after the mock with no report). Uploading a report marks it Sent. | Must |
| FR-10.5 | Upload study materials per candidate. | Must |
| FR-10.6 | Payments work as in A2.6, in SAR with a locked LKR rate. | Must |
| FR-10.7 | Score sheet per mock: 5 criteria scored 1 to 10 (technical QS knowledge, measurement & BOQ, contracts & commercial, communication, confidence & presentation), strengths, areas to improve, a recommendation (Interview ready, Nearly ready, Needs more practice) and a "share with candidate" toggle. Show score progress across a candidate's mocks. | Should |
| FR-10.8 | Candidate details include target role/pathway and years of experience. | Should |

### A2.10 Advanced QS'ing module assessments

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-11.1 | Six modules per Advanced QS'ing batch, each with one assessment: title, instructions, question paper files, due date, total marks and an optional online-form link. This applies to Advanced QS'ing only. | Must |
| FR-11.2 | ACL sees per student and module: Not submitted, Submitted, Marked or Overdue, with the submitted files and a "late" flag. Students can submit a new version until it is marked; all versions are kept. | Must |
| FR-11.3 | ACL enters a mark and feedback, and can attach a marked script or work received by email or WhatsApp; the student is notified. | Must |

### A2.11 Registrations

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-12.1 | New registrations from the online forms appear in a Registrations inbox with all answers and the receipt. | Must |
| FR-12.2 | ACL approves a registration (creates the student account and enrolment, records the first payment, sends the access email) or rejects it with a reason. | Must |
| FR-12.3 | Separate registration form for Mock Interview candidates, including session, mock package (1, 2 or 3) and document uploads (CV, case study reports). | Must |

### A2.12 Settings

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-14.1 | Edit default exchange rates (see FR-14.3), tax rate, ACL contact details and email templates. | Must |
| FR-14.2 | Contact links shown in the footer: WhatsApp +94 76 313 6718, admin@aclacademysl.com, aclacademysl.com, Facebook, LinkedIn, Instagram. | Must |
| FR-14.3 | Default exchange rates update every day from ExchangeRate-API, with an "Update now" button. Each currency can be switched between Automatic and Manual. A move of more than 5% waits for an admin to accept it. If the service fails, the last saved rates stay in use and admins are notified. Saved payments are never changed (FR-7.3). | Must |

### A2.13 Admin tools

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-18.1 | "View as student": an admin opens a read-only copy of any student's portal. | Should |
| FR-18.2 | WhatsApp click-to-chat links with prefilled messages for: overdue reminder, mock reminder, report ready. | Should |

## A3. Functional requirements: student portal and registration

A student signs in and lands on their own portal. Everything they see is filtered to their own record and enrolments. A student with several enrolments sees one section per enrolment.

### A3.1 Student portal

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-15.1 | Home shows course, batch, start and end dates, classes completed of total, the next class or mock with its Join link, latest notices and the batch WhatsApp group link. | Must |
| FR-15.2 | My classes: month-by-month list with each class's topic, date, meeting link and a materials panel marked "Ready to view" when files exist; files open or download. | Must |
| FR-15.3 | My payments: total course fee, paid, the balance due with its due date and status, and history (same figures as the admin view). | Must |
| FR-15.4 | Pay & upload: the student enters any amount, currency, payment date, method, bank name and receipt number, and attaches the receipt (PDF or image, up to 10 MB each). The payment shows as Pending until ACL confirms. | Must |
| FR-15.5 | ACL is notified of each upload on the dashboard and under the student's name in the batch; the student is notified when it is confirmed or rejected. | Must |
| FR-15.6 | Notices from ACL for their batch and course. | Must |
| FR-15.8 | Mock Interview candidates: Mock 1/2/3 schedule with date, time and Teams link under each mock, report download and shared score sheet when sent, and study materials. | Must |
| FR-15.9 | Advanced QS'ing students: Assessments page with 6 modules; open the brief, submit files, see status, mark and feedback. | Must |
| FR-15.10 | Profile: view details, change password, update phone and location. | Should |
| FR-15.11 | Footer with ACL contacts and admin@aclacademysl.com. | Must |

FR-15.7 is not used.

### A3.2 Online registration forms

The forms are part of the same Next.js app at a public URL per batch (for example `/register/qs-practice/b13`), so the course and batch come from the link. The Mock Interview form is at `/register/mock-interview/[session]`.

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-16.1 | No login needed to register. | Must |
| FR-16.2 | On phones the form shows one step per screen with a progress bar, Back and Next; Next is blocked until required answers are valid. On a computer it may show as one page. | Must |
| FR-16.3 | Step 1, Course & details: course and batch (from link), full name as on ID, email, WhatsApp with country code, country, city. | Must |
| FR-16.4 | Step 2, Identity: ID type dropdown (Sri Lanka NIC, UAE Emirates ID, Saudi Iqama / National ID, Qatar ID, Oman Resident Card / Civil ID, Kuwait Civil ID, Bahrain CPR, Passport, Other) and ID number with a format hint. | Must |
| FR-16.5 | Step 3, Work, study & course questions: working/studying, job title and company, highest qualification, how they heard about ACL, plus course-specific questions. | Must |
| FR-16.6 | Step 4, Payment & receipt: the course fee is shown; the applicant enters any amount paid, currency, payment date, bank name, receipt number, receipt upload (JPG, PNG or PDF, up to 10 MB, 1 to 3 files). | Must |
| FR-16.7 | Step 5, Confirm & submit: required declarations (details correct, terms and refund policy, data storage) and optional WhatsApp group and newsletter opt-ins. | Must |
| FR-16.8 | After submit: thank-you screen, confirmation email to the applicant, email to admin@aclacademysl.com, and a new item in the Registrations inbox (FR-12.1). | Must |
| FR-16.9 | Reject duplicate submissions with the same email for the same batch, and protect the form with a CAPTCHA. | Should |

### A3.3 Notifications

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-17.1 | In-app notification bell for admins and students with unread count. | Must |
| FR-17.2 | Email notifications for: account access, class rescheduled, payment confirmed or rejected, balance due in 3 days and overdue, mock report sent, assessment marked, new notice. | Must |
| FR-17.3 | WhatsApp click-to-chat links on every phone number. | Must |
| FR-17.4 | Automated WhatsApp messages through the WhatsApp Business API. | Could |

## A4. Non-functional requirements

Targets assume up to about 1,000 students, a small number of admin users and 100 people online at once in the first two years.

### A4.1 Security and privacy

| ID | Requirement | Priority |
| --- | --- | --- |
| NFR-1.1 | HTTPS everywhere (TLS 1.2+), HSTS enabled. | Must |
| NFR-1.2 | Passwords hashed with bcrypt or Argon2; minimum 8 characters; lock sign-in for 15 minutes after 5 failed attempts. | Must |
| NFR-1.3 | Role and ownership checks on every server action and API route, not only in the UI; students can never read another student's data. | Must |
| NFR-1.4 | Two-factor authentication for admin accounts. | Should |
| NFR-1.5 | Uploaded files stored in private object storage (for example S3 or Cloudflare R2) and served through short-lived signed URLs; files scanned for malware where possible. | Must |
| NFR-1.6 | Protection against OWASP Top 10 risks: parameterised queries (ORM), CSRF protection, input validation (Zod), output escaping, rate limiting on sign-in and the registration forms. | Must |
| NFR-1.7 | Personal data handled in line with Sri Lanka's Personal Data Protection Act No. 9 of 2022; ID numbers visible only to admins; a student can ask for their data to be exported or deleted. | Must |
| NFR-1.8 | Secrets kept in environment variables, never in the code repository. | Must |

### A4.2 Performance

| ID | Requirement | Priority |
| --- | --- | --- |
| NFR-2.1 | Pages load in under 2.5 s (Largest Contentful Paint) on a 4G phone. | Must |
| NFR-2.2 | 95% of API responses in under 500 ms at 100 concurrent users. | Must |
| NFR-2.3 | File uploads up to 25 MB per file for class materials and 10 MB for receipts, with an upload progress bar. | Must |
| NFR-2.4 | Tables show 20 rows a page, with search, "Sort by", row numbers and page numbers, and say how many entries there are; dashboard totals come from indexed SQL queries. | Should |

### A4.3 Availability, backup and recovery

| ID | Requirement | Priority |
| --- | --- | --- |
| NFR-3.1 | 99.5% monthly uptime. | Must |
| NFR-3.2 | Automated daily PostgreSQL backups kept 30 days, with point-in-time recovery; restore tested every 3 months. | Must |
| NFR-3.3 | Recovery point objective 24 hours or less; recovery time objective 4 hours or less. | Must |
| NFR-3.4 | Uploaded files stored with versioning so deleted files can be recovered for 30 days. | Should |

### A4.4 Usability and design

| ID | Requirement | Priority |
| --- | --- | --- |
| NFR-4.1 | Mobile first and responsive from 360 px phones to desktop; the student portal and registration forms must be fully usable on a phone. Signed-in pages use a full-height left sidebar that becomes a slide-in drawer under 900 px; tables become stacked cards under 600 px. | Must |
| NFR-4.2 | ACL branding through a Tailwind theme: ACL logo; Inter for text, Plus Jakarta Sans for headings and key figures, JetBrains Mono for codes; colours #0F3590 (primary), #F5925A (accent), #F4F1EA (page background). | Must |
| NFR-4.3 | Accessibility to WCAG 2.1 AA: contrast, keyboard use, labels on every form field. | Should |
| NFR-4.4 | English interface; dates shown as DD MMM YYYY; money shown with currency code and thousands separators. | Must |
| NFR-4.5 | Full-screen presentation mode for demos. | Could |

### A4.5 Data integrity

| ID | Requirement | Priority |
| --- | --- | --- |
| NFR-5.1 | Money stored as NUMERIC(14,2) (never floating point); exchange rates as NUMERIC(14,6). | Must |
| NFR-5.2 | Locked rates and LKR values on confirmed payments cannot be edited without an admin override action that is logged. | Must |
| NFR-5.3 | Foreign keys and constraints in PostgreSQL; records are soft-deleted (archived), not removed. | Must |
| NFR-5.4 | All times stored in UTC and shown in Asia/Colombo time (with the candidate's own time zone for mock interviews). | Must |

### A4.6 Maintainability and technology

| ID | Requirement | Priority |
| --- | --- | --- |
| NFR-6.1 | Next.js (App Router) with TypeScript, Tailwind CSS, Lucide icons, PostgreSQL 15+, Prisma with migrations, Auth.js for sign-in. | Must |
| NFR-6.2 | Code in Git with pull-request review; separate development, staging and production environments. | Must |
| NFR-6.3 | Automated tests for payment calculations, status rules (overdue, report pending/overdue) and access control; CI runs them on every pull request. | Must |
| NFR-6.4 | Transactional email through a provider such as Resend, Postmark or Amazon SES with ACL's domain verified (SPF, DKIM). | Must |
| NFR-6.5 | Error tracking and logs (for example Sentry) with alerts to ACL's developer. | Should |
| NFR-6.6 | Hosting on Vercel or a VPS with a managed PostgreSQL service; region close to Sri Lanka and the Gulf (for example Singapore or Mumbai). | Should |

### A4.7 Audit and reporting

| ID | Requirement | Priority |
| --- | --- | --- |
| NFR-7.1 | Audit log of sign-ins and of changes to students, payments, expenses and settings, kept for at least 2 years. | Must |
| NFR-7.2 | Reports export to Excel (.xlsx) and PDF. | Should |

---

# Part B: Development plan

## B1. Overview

Release 1 ships in 10 phases over about 20 weeks for one full-time developer. It covers every **Must** requirement; the **Should** items next to them are built in the same phase. With two developers, phases 5 to 8 run in parallel and launch moves to about week 13.

The build order follows the data: auth and schema, then courses and batches, then students and registrations, then payments. Classes, the student portal, the course-specific modules and finance build on those.

## B2. UI prototype: screens to routes

| Prototype screen | What it holds | Route | Phase |
| --- | --- | --- | --- |
| Admin home | Course tiles; new student payments panel; payments ring (total, paid, outstanding in LKR); finance box; mock reports to send; coming up in 14 days; overdue instalments with WhatsApp Remind | `/admin` | 2, 4, 7, 8 |
| All payments | Year/month filter; LKR received by month × course; one card per course with KPIs and a row per batch | `/admin/payments` | 4 |
| Finance | Period filter; income, expenses, net profit, estimated tax, profit after tax; by month; expenses by category; profit by course; expense list | `/admin/finance` | 8 |
| Course page | Coloured hero with 5 KPIs; batch or session boxes; Add batch; course settings | `/admin/courses/[courseId]` | 2 |
| Batch workspace (class courses) | Sidebar: Student details, Classes & slides, Assessments (Advanced QS'ing only), Payments, Notices, Batch settings, Student portal preview; other batches listed below | `/admin/courses/[courseId]/[batchId]/*` | 3 to 7 |
| Session workspace (Mock Interview) | Sidebar: Candidate details, Interview schedule, Interview reports, Payments, Notices, Session settings | same pattern | 7 |
| Batch payments | Sub-tabs: Fees by student, Student uploads, Overdue, Payment history (in LKR with rate) | `.../payments` | 4 |
| Student profile | Details, due payment (balance, due date, status), payments received, portal access | `/admin/students/[id]` | 3, 4 |
| Candidate page | Tabs: Mock schedule, Interview reports, Study materials, Payments, Details | `.../people/[id]` | 7 |
| Student portal | Welcome hero with "Next up" and Join; notices; one section per enrolment (class schedule by month with "Ready to view" materials, My payments with Pay & upload, module assessments) | `/portal` | 6 |

The prototype also has attendance and lifetime-access request screens. **Do not build them**; they are out of scope for release 1.

### Prototype behaviour to change in the build

| # | Prototype does | Build does | Why |
| --- | --- | --- | --- |
| 1 | Student uploads count as paid immediately, then ACL marks them checked | Uploads stay Pending and are excluded from Paid until ACL confirms | FR-7.7 (confirmed by ACL) |
| 2 | ACL links a student by pasting their account ID | Approving a registration creates and links the account | FR-1.2, FR-12.2 (confirmed by ACL) |
| 3 | Entering a different rate on a payment overwrites the default rate in Settings | The payment keeps its own locked rate; Settings changes only from the Exchange rates screen | FR-7.3, NFR-5.2 |
| 4 | Students, payments and classes are hard-deleted | Soft delete (archive) with an audit entry | NFR-5.3, NFR-7.1 |
| 5 | Dates follow the browser locale | Fixed format DD MMM YYYY | NFR-4.4 |
| 6 | "Copy as spreadsheet" copies tab-separated text | Real .xlsx and PDF downloads | FR-4.6, FR-8.4 |
| 7 | Reminders only through WhatsApp links | WhatsApp link plus the email reminder button | FR-4.1, FR-17.2 |
| 8 | Batch rename rewrites every linked record by name | Records link by batch ID | NFR-5.3 |
| 9 | Plus Jakarta Sans + Inter; extra tile colours #1B6E80, #7A3E6C, #C26544 | Inter, Plus Jakarta Sans and JetBrains Mono; #0F3590, #F5925A, #F4F1EA; tiles use shades of the first two | NFR-4.2 |
| 10 | Data kept in the browser (IndexedDB) | PostgreSQL through server actions | NFR-6.1 |

## B3. Tech stack

| Layer | Choice | Requirement |
| --- | --- | --- |
| Framework | Next.js 15 (App Router), TypeScript, React Server Components + Server Actions | NFR-6.1 |
| Styling | Tailwind CSS v4 with ACL theme tokens; Inter, Plus Jakarta Sans and JetBrains Mono (via `next/font`); colours #0F3590, #F5925A, #F4F1EA | NFR-4.2 |
| Icons | lucide-react | NFR-6.1 |
| UI primitives | shadcn/ui (Radix based, copied into the repo) | NFR-4.3 |
| Tables | TanStack Table | NFR-2.4 |
| Forms + validation | React Hook Form + Zod; one Zod schema shared by client and server | NFR-1.6, FR-16.2 |
| Database | PostgreSQL 16, managed (Neon, Supabase or DigitalOcean) in Singapore or Mumbai | NFR-6.6 |
| ORM | Prisma with migrations; `Decimal` for money and rates | NFR-5.1 |
| Auth | Auth.js v5 Credentials provider, Argon2 hashing, database sessions; TOTP 2FA for admins | FR-1.1, NFR-1.2, NFR-1.4 |
| File storage | Cloudflare R2 (S3 API), private bucket with versioning; browser uploads through presigned URLs | NFR-1.5, NFR-2.3, NFR-3.4 |
| Email | Resend + React Email templates; SPF/DKIM on aclacademysl.com | NFR-6.4, FR-17.2 |
| Background jobs | Vercel Cron routes (or pg-boss on a worker if self-hosted) | Overdue emails, 3-day reminders, report status |
| Exports | ExcelJS for .xlsx; @react-pdf/renderer for PDF | FR-4.6, FR-8.4, NFR-7.2 |
| CAPTCHA + rate limiting | Cloudflare Turnstile; rate limits in Postgres or Upstash Redis | FR-16.9, NFR-1.6 |
| Monitoring | Sentry | NFR-6.5 |
| Testing | Vitest (unit), Playwright (end to end), GitHub Actions CI | NFR-6.3 |

### Architecture rules

- **One permission helper.** Every Server Action and Route Handler calls `requireAdmin()` or `requireOwnStudent()` first.
- **Business logic in `src/server/`.** It is the only code that touches the database.
- **Money is never a JS float.** Amounts move as strings or `Prisma.Decimal`; totals are summed in SQL.
- **Statuses are computed.** Balance overdue, report Pending/Overdue, assessment Overdue and class upcoming/completed come from dates in one tested module (`src/server/status.ts`). Cron jobs only send emails.
- **Audit by default.** A Prisma client extension writes `audit_log` rows for students, enrolments, payments, refunds, expenses and settings.
- **One payments service.** The admin views and the student portal read payment figures from the same functions, so they always match (FR-15.3).

## B4. Project structure

```
src/
  app/
    (auth)/login, forgot-password, reset-password, set-password
    (admin)/admin/
      page.tsx                       # dashboard
      courses/[courseId]/page.tsx    # course hero + batch boxes
      courses/[courseId]/[batchId]/
        layout.tsx                   # batch workspace sidebar
        students/ classes/ assessments/ payments/ notices/ settings/
        candidates/ schedule/ reports/          # Mock Interview sessions
      students/[studentId]/
      payments/  refunds/  finance/  expenses/
      registrations/  notices/  users/  settings/  audit/
    (student)/portal/
      page.tsx  classes/  payments/  payments/upload/  notices/
      mocks/  assessments/  profile/
    (public)/register/[course]/[batch]/
    (public)/register/mock-interview/[session]/
    api/  uploads/presign  cron/*  exports/*
  server/
    auth/        # requireAdmin, requireOwnStudent
    services/    # courses, batches, students, enrolments, payments, fx, refunds,
                 # classes, materials, mocks, assessments, finance,
                 # registrations, notices, notifications, audit
    status.ts    # all date-based status rules
    jobs/        # overdue, reminders, mock-report-status
  components/ ui/ (shadcn), layout/, tables/, forms/, upload/
  lib/ money.ts, dates.ts (DD MMM YYYY), currency.ts, whatsapp.ts
  emails/        # React Email templates
prisma/ schema.prisma, migrations/, seed.ts
tests/ unit/, e2e/
docs/ SPEC.md, prototype/ACL_Academy_Portal.html
```

## B5. Database schema

Every table has `id` (UUID), `created_at`, `updated_at` and `archived_at` (soft delete). Money columns are `NUMERIC(14,2)`; rate columns are `NUMERIC(14,6)`.

| Table | Key fields | Requirement |
| --- | --- | --- |
| users | email, password_hash, role (`admin`, `student`), name, phone, active, totp_secret, failed_logins, locked_until, must_change_password | FR-1.x, NFR-1.2, NFR-1.4 |
| courses | name, code, description, currency, default_fee, grouping (`batch`, `session`), type (`standard`, `mock_interview`), colour, has_assessments, module_names (6), mock_prices (JSON: 1→300, 2→550, 3→750) | FR-2.5 |
| syllabus_items | course_id, number, topic; files for pre-uploaded materials | FR-3.4, FR-5.2 |
| batches | course_id, code, start_date, end_date, total_classes, status (`upcoming`, `running`, `completed`), class_days, class_time, fee, fee_due_date, whatsapp_group_url | FR-3.x |
| students | user_id, full_name, email, whatsapp, country, city, location, work_status, job_title, company, id_type, id_number, timezone, target_role, experience_years | FR-4.x, FR-10.8 |
| enrolments | student_id, batch_id, fee, currency, discount_amount, discount_note, mock_package (1–3), status | FR-4.7, FR-7.4 |
| instalments | enrolment_id, number (1), label ("Course fee"), amount (net fee), due_date, reminder stamps: one live row per enrolment | FR-7.1 |
| payments | enrolment_id, amount, currency, rate_to_lkr, amount_lkr, rate_locked_at, paid_on, method, bank_name, receipt_no, status (`pending`, `confirmed`, `rejected`), source (`admin`, `student`, `registration`), confirmed_by, confirmed_at, review_note | FR-7.x |
| refunds | enrolment_id, amount, currency, rate_to_lkr, amount_lkr, refunded_on, reason | FR-4.5 |
| classes | batch_id, applies_to_all_batches, number, topic, starts_at (nullable), meeting_link, lecturer, notes, status | FR-5.x |
| mocks | enrolment_id, number (1–3), kind, interviewer, starts_at, teams_link, status (`scheduled`, `completed`, `cancelled`, `no_show`), notes, report_sent_at | FR-10.3, FR-10.4 |
| mock_scores | mock_id, technical, measurement, commercial, communication, confidence (1–10), strengths, improve, verdict, published | FR-10.7 |
| assessments | batch_id, module_no (1–6), title, instructions, due_date, total_marks, online_link | FR-11.1 |
| submissions | assessment_id, enrolment_id, version, submitted_at, note, mark, feedback, marked_at | FR-11.2, FR-11.3 |
| expenses | date, category, description, amount, currency, rate_to_lkr, amount_lkr, course_id (null = General), method, note | FR-8.1 |
| registrations | course_id, batch_id, answers (JSONB), status (`new`, `approved`, `rejected`), reject_reason | FR-12.x, FR-16.x |
| notices | course_id, batch_id (null = whole course), audience, title, body, emailed_at | FR-9.x |
| notifications | user_id, type, title, link, read_at | FR-17.1 |
| files | owner_type, owner_id, kind (file, link), r2_key or url, name, mime, size, uploaded_by | NFR-1.5 |
| exchange_rates | currency, rate_to_lkr, effective_from, source (`manual`, `automatic`), status (`active`, `held`) (suggested rates only) | FR-14.1, FR-14.3 |
| settings | key/value: tax rate, contact details, email templates | FR-8.3, FR-14 |
| audit_log | actor_id, action, entity, entity_id, before (JSONB), after (JSONB), ip | FR-7.8, NFR-7.1 |

There is **no** `attendance` table and **no** `requests` table in release 1.

Constraints in the database, not just in code:

- `UNIQUE (batch_id, lower(email))` on registrations (FR-16.9).
- `UNIQUE (enrolment_id, number)` and `CHECK (number BETWEEN 1 AND 3)` on instalments and mocks.
- `UNIQUE (batch_id, module_no)` and `CHECK (module_no BETWEEN 1 AND 6)` on assessments.
- A trigger that blocks updates to `rate_to_lkr` and `amount_lkr` on confirmed payments unless the admin-override session flag is set (NFR-5.2).
- Indexes on `payments (status, paid_on)`, `instalments (due_date)`, `enrolments (batch_id)` and `classes (batch_id, starts_at)` (NFR-2.4).

## B6. Phases

Each phase ends with something ACL can click through on staging. A phase is done when its exit check passes and its tests are green in CI.

### Phase 0: Foundation (week 1)

- [ ] Next.js + TypeScript + Tailwind v4 + lucide-react + shadcn/ui; ESLint, Prettier, Husky
- [ ] Tailwind theme: Inter, Plus Jakarta Sans and JetBrains Mono; #0F3590 (primary), #F5925A (accent), #F4F1EA (page background); ACL logo (NFR-4.2)
- [ ] App shells: admin top bar + sidebar, student layout, public layout, footer with ACL contacts (FR-14.2, FR-15.11)
- [ ] UI kit ported from the prototype: CourseTile, BatchBox, CourseHero with KPI strip, KpiCard, PayRing box, FinanceBox, ClassTile (empty / upcoming / today / done), DropZone (10-file limit), FileChip, MockCard, TeamsLinkBox, AssessmentCard, StatusTag, PillTabs, UnderlineTabs, StackTable (rows become cards under 600 px), FormDialog, ConfirmDialog, Toast, WhatsAppLink
- [ ] GitHub repo, PR template, GitHub Actions CI; dev, staging and prod environments; Sentry (NFR-6.2, NFR-6.5)

**Exit check:** an empty, branded admin shell and student shell are deployed to staging.

### Phase 1: Auth, roles, schema core (weeks 2 to 3)

- [ ] Prisma schema for users, settings, audit_log, files; first migration; seed the first admin
- [ ] Sign in, sign out, password reset email, lockout after 5 failed attempts for 15 minutes (FR-1.1, NFR-1.2)
- [ ] `requireAdmin` / `requireOwnStudent` helpers and route-group guards (FR-1.3, NFR-1.3)
- [ ] User management: add, edit, deactivate admin users (FR-1.4); TOTP 2FA for admins (NFR-1.4)
- [ ] Presigned upload to R2 with a progress bar, file-type allow-list, size limits and signed download URLs (NFR-1.5, NFR-2.3)
- [ ] Audit log extension; Settings page for tax rate, contacts, default exchange rates and email templates (FR-14.1, NFR-7.1)
- [ ] Email sending with Resend and a base template; notifications table and bell (FR-17.1)

**Exit check:** an admin signs in with 2FA, uploads a file and sees the change in the audit log.

### Phase 2: Courses, batches, dashboard tiles (weeks 4 to 5)

- [ ] Add course: name, code, currency, fee, plans, grouping, tile colour, module names, mock prices (FR-2.5)
- [ ] Per-course syllabus with pre-uploaded materials per class number (FR-3.4, FR-5.2)
- [ ] Create, edit and close batches and sessions with status, class days and time, WhatsApp group link (FR-3.3)
- [ ] Dashboard course tiles, course page summary boxes and batch boxes (FR-2.1, FR-3.1, FR-3.2)
- [ ] Seed the four launch courses, their syllabi and batches (B11, B12, A3, AI-1, the APC sessions)

**Exit check:** the dashboard shows four course tiles and opens each batch workspace.

### Phase 3: Registrations and students (weeks 6 to 7)

- [ ] Public multi-step form at `/register/[course]/[batch]`: 5 steps, progress bar, per-step Zod validation, one page on desktop (FR-16.1 to FR-16.7)
- [ ] Mock Interview form with session, package 1/2/3, CV and case study uploads (FR-12.3)
- [ ] Turnstile, rate limit, duplicate-email block; thank-you screen and confirmation emails (FR-16.8, FR-16.9)
- [ ] Registrations inbox; approve (create user, student, enrolment and first payment, send access email) or reject with a reason (FR-12.1, FR-12.2, FR-1.2)
- [ ] Batch student list with all FR-4.1 columns, totals row and clickable WhatsApp links (FR-4.1, FR-17.3)
- [ ] Student add, edit, move batch, deactivate; profile page; several enrolments per student (FR-4.2, FR-4.3, FR-4.7)
- [ ] Global search and filter; export batch list to Excel/CSV (FR-4.4, FR-4.6)

**Exit check:** an applicant registers on a phone, ACL approves, and the student receives sign-in details.

### Phase 4: Payments (weeks 8 to 10)

- [ ] One course fee per enrolment, any amount paid towards it; balance due with Paid / Part paid / Due / Overdue (FR-7.1, FR-7.5, D-7)
- [ ] Record payment with currency, method, bank, receipt number and files; rate pre-filled from Settings and locked on save (FR-7.2, FR-7.3)
- [ ] Per-student totals, history and discount flag (FR-7.4)
- [ ] Pending queue for student uploads: confirm or reject with a note; pending never counts as paid (FR-7.7)
- [ ] All payments page with filters and LKR totals; month × course matrix; dashboard payments box (FR-7.6, FR-2.2)
- [ ] Refunds that deduct from totals (FR-4.5); payment audit log; admin rate override (FR-7.8, NFR-5.2)
- [ ] "Balance payment reminder" email button, WhatsApp reminder link, nightly due-in-3-days and overdue emails (FR-4.1, FR-17.2, FR-18.2)
- [ ] Unit tests for every payment calculation and status rule (NFR-6.3)

**Exit check:** an SAR payment is recorded, its rate stays locked after a Settings rate change, a student upload stays out of Paid until confirmed, and the totals match in every view.

### Phase 5: Classes, materials, notices (weeks 11 to 12)

- [ ] Class calendar grouped by month, pre-filled from the syllabus; upcoming/today/completed status (FR-5.1)
- [ ] Up to 10 files per class; an upload to an empty slot creates the class (FR-5.2, FR-5.3)
- [ ] Reschedule with portal + email notice to the batch; meeting link, lecturer, notes, all-batches option (FR-5.4, FR-5.5, FR-5.6)
- [ ] Notices to a batch, a course or everyone, with an attachment and optional email (FR-9.1, FR-9.2)

**Exit check:** ACL uploads materials to Class 03 and reschedules Class 04, and the batch is notified.

### Phase 6: Student portal (weeks 13 to 14)

- [ ] Home: course, batch, dates, progress, next class or mock with Join link, latest notices, WhatsApp group (FR-15.1)
- [ ] My classes with a "Ready to view" materials panel (FR-15.2)
- [ ] My payments from the same payments service as the admin view (FR-15.3)
- [ ] Pay & upload; admin alerts; confirm/reject notices to the student (FR-15.4, FR-15.5)
- [ ] Notices and profile: change password, phone, location (FR-15.6, FR-15.10)
- [ ] One portal section per enrolment; "View as student" read-only preview for admins (FR-4.7, FR-18.1)
- [ ] Playwright tests proving a student cannot open another student's records (NFR-1.3)

**Exit check:** a student completes every portal task on a 360 px phone.

### Phase 7: Mock Interview Program and assessments (weeks 15 to 16)

- [ ] Candidate list per session with package, Mock 1/2/3 dates and report status (FR-10.2)
- [ ] Per mock: date and time in the candidate's time zone, type, interviewer, status, Teams link, files, report; Sent/Pending/Overdue (FR-10.3, FR-10.4)
- [ ] Study materials per candidate; SAR payments reuse phase 4 (FR-10.5, FR-10.6)
- [ ] Score sheet and score progress across mocks (FR-10.7, FR-10.8)
- [ ] Student mock page (FR-15.8)
- [ ] Advanced QS'ing: 6 module assessments, submissions with versions and late flag, mark and feedback with notices (FR-11.1 to FR-11.3, FR-15.9)
- [ ] Dashboard alerts and "Coming up" (FR-2.4, FR-2.6)

**Exit check:** a candidate books 3 mocks, and a report left unsent for more than 3 days shows as Overdue.

### Phase 8: Finance (week 17)

- [ ] Expenses with category, course, currency, locked LKR rate and receipts (FR-8.1)
- [ ] Income from confirmed payments minus refunds; profit, tax and profit after tax by year and month; expenses by category; profit by course (FR-8.2, FR-8.3)
- [ ] Dashboard finance summary (FR-2.3); Excel and PDF export (FR-8.4, NFR-7.2)

**Exit check:** finance totals for a test month match a hand-made spreadsheet.

### Phase 9: Hardening and data protection (week 18)

- [ ] OWASP review: CSRF, headers, HSTS, rate limits, Zod on every input (NFR-1.1, NFR-1.6)
- [ ] PDPA: ID numbers visible to admins only; export or delete a student's data on request (NFR-1.7)
- [ ] Performance: LCP under 2.5 s on 4G, paginated lists, load test at 100 users (NFR-2.1, NFR-2.2, NFR-2.4)
- [ ] Accessibility to WCAG 2.1 AA (NFR-4.3); backups with point-in-time recovery and a first restore test (NFR-3.2)

### Phase 10: UAT, data migration, launch (weeks 19 to 20)

- [ ] Import current students and payment history from ACL's spreadsheets
- [ ] UAT with the ACL owner against each Must requirement; fix list
- [ ] Production cut-over, DNS, email domain checks, monitoring alerts
- [ ] Short admin guide and student welcome email

**Later (Could):** automated WhatsApp messages (FR-17.4), presentation mode (NFR-4.5), online card payment gateway, attendance, lifetime-access requests.

## B7. Timeline

| Phase | Name | Weeks |
| --- | --- | --- |
| 0 | Foundation | 1 |
| 1 | Auth, roles, schema core | 2 to 3 |
| 2 | Courses, batches, dashboard tiles | 4 to 5 |
| 3 | Registrations and students | 6 to 7 |
| 4 | Payments | 8 to 10 |
| 5 | Classes, materials, notices | 11 to 12 |
| 6 | Student portal | 13 to 14 |
| 7 | Mock Interview Program and assessments | 15 to 16 |
| 8 | Finance | 17 |
| 9 | Hardening and data protection | 18 |
| 10 | UAT, data migration, launch | 19 to 20 |

Payments (phase 4) is the longest and riskiest phase, so it gets 3 weeks and the most tests.

## B8. Testing, security and deployment

| Area | What is tested | Tool |
| --- | --- | --- |
| Payments | Totals, balance, discounts, refunds, FX conversion to LKR, rate lock, balance due, pending excluded from paid | Vitest |
| Status rules | Balance overdue; mock report Sent / Pending (≤ 3 days) / Overdue (> 3 days); assessment overdue; class upcoming/today/completed | Vitest with a fixed clock |
| Access control | Student A gets 403 on student B's payments, files and profile; admin-only fields (ID numbers) hidden from students | Vitest + Playwright |
| Key journeys | Register → approve → sign in → upload payment → confirm; class reschedule email | Playwright on staging |
| Performance | 100 concurrent users, p95 API time under 500 ms | k6 against staging |

- **Environments:** `dev` (local Docker Postgres), `staging` (seeded test data), `prod`; each has its own database, R2 bucket and secrets (NFR-1.8).
- **Hosting:** Vercel (Singapore) with Neon Postgres in Singapore is the fastest path. A VPS with Docker and managed Postgres costs less but needs more upkeep.
- **Migrations:** `prisma migrate deploy` runs in CI before each release; every migration is reviewed in its PR.
- **Backups:** daily, kept 30 days, point-in-time recovery; restore drill every 3 months (NFR-3.2, NFR-3.3).
- **Uptime:** external monitor for the 99.5% target (NFR-3.1).

---

# Part C: Decisions and open items

## C1. Decisions made by ACL

| # | Decision | Affects |
| --- | --- | --- |
| D-1 | Attendance is out of scope for release 1. Do not build the prototype's attendance screens or table. | A1.1, B2, B5 |
| D-2 | Lifetime-access requests are out of scope for release 1. Do not build the prototype's request screens or table. | A1.1, B2, B5 |
| D-3 | Student payment uploads stay Pending and do not count as paid until ACL confirms them. | FR-7.7 |
| D-4 | Approving a registration creates the student account. There is no manual account linking. | FR-1.2, FR-12.2 |
| D-5 | Fonts are Inter (text), Plus Jakarta Sans (headings, key figures) and JetBrains Mono (codes); changed from Poppins-only at ACL's request, Dec 2026. Colours are #0F3590, #F5925A and #F4F1EA. | NFR-4.2 |
| D-6 | Only three roles: Admin (Super admin), Student (students and candidates), Applicant. No lecturer role. | A1.3 |
| D-7 | No payment plans (full, 2 or 3 payments). Students pay any amount towards the course fee; the rest shows as the balance due on the admin student profile, the batch views and the student portal. Changed at ACL's request, Dec 2026. | FR-2.5, FR-3.3, FR-4.1, FR-7.1, FR-7.2, FR-7.5, FR-15.3, FR-15.4, FR-16.6 |
| D-8 | Default exchange rates update daily from ExchangeRate-API (free open access, credit link required), with a manual switch per currency. Closes O-2. Dec 2026. | FR-14.1, FR-14.3 |
| D-9 | "Forgot password" works for students only. An admin who forgets their password gets a new set-password link from whoever runs the server (`npm run admin -- link <email>`). Jan 2027. | FR-1.1 |

## C2. Corrections made to version 1

- Payments section renumbered A2.6; FR-7.x IDs kept.
- FR-10.1 merged into FR-12.3 (it was a duplicate with no priority).
- FR-10.6 now points to A2.6; FR-16.8 now points to FR-12.1.
- FR-15.7 marked as not used.
- NFR-1.4 and the staff-user target reworded for a single admin role.
- New requirements added from the prototype: FR-2.6, FR-4.7, FR-5.6, FR-10.7, FR-10.8, FR-18.1, FR-18.2.

## C3. Open items

| # | Question | Suggested answer | Needed by |
| --- | --- | --- | --- |
| O-1 | Which tax rate and method should finance use (company or individual, and from which date)? | ACL's accountant confirms | Phase 8 |
| O-2 | Exchange rate source: entered manually by ACL, or fetched daily from a rates API (for example the Central Bank of Sri Lanka) and editable? There is no official Google conversion API. | Decided (D-8): daily from ExchangeRate-API, editable, with a "check on Google" link | Phase 4 |
| O-3 | Should students sign in with email and password only, or also with Google/Microsoft? | Email and password only for release 1 | Phase 1 |
| O-4 | Refund policy text for the registration form. | ACL supplies | Phase 3 |
| O-5 | Fee due dates: fixed per batch, or set per student? | Default from the batch, editable per student | Phase 4 |
| O-6 | FR-1.2 says a system-generated password is emailed. | Send a one-time "set your password" link instead; it is safer and meets the same need | Phase 3 |
| O-7 | Allowed file types. | PDF, Word, PowerPoint, Excel, images, ZIP; 25 MB for materials, 10 MB for receipts | Phase 1 |
| O-8 | Hosting budget and preferred provider. | Vercel + Neon (Singapore) | Phase 0 |
| O-9 | Confirm the default course fees and mock package prices in A1.2. | ACL confirms | Phase 2 |

## C4. Sign-off

| Name | Role | Decision | Date |
| --- | --- | --- | --- |
|  | ACL Academy owner |  |  |
|  | Developer |  |  |
