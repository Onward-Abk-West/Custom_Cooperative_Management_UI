# Member onboarding and corrections UI

This UI consumes API [PR #79](https://github.com/Onward-Abk-West/Custom_Cooperative_Management_api/pull/79), reviewed at `3454a01613ba42c0d56120dfc87286b48b3e481e`. Deploy that API revision and its required database migrations before enabling these workflows. API [PR #80](https://github.com/Onward-Abk-West/Custom_Cooperative_Management_api/pull/80) adds the preferred enrolment-date workbook header; legacy headers remain accepted.

## Provisioned screens

| Screen | Role | Behavior |
| --- | --- | --- |
| Login | First-time member | Sends both the identified member contact and temporary credential before PIN setup. |
| Members → Profile Corrections | Admin | Paged correction queue with eight issue filters and links to member profiles. |
| Member profile | Admin | PATCH ordinary-member details; send activated-member name/contact corrections for Supervisor review; save enrolment date separately. |
| Member profile | Supervisor / Developer Superadmin | Direct profile PATCH, including explicit clearing of optional contacts and enrolment month/year. |
| Member profile → Temporary credential | Admin, existing officer scopes | Confirm reissue, show replacement and expiry. Server validates activation, contact completeness, society and role restrictions. |
| Profile Update Requests | Supervisor | Compare current and proposed values, approve/reject with confirmation, prevent self-review, handle stale/duplicate requests through server errors. |
| Members → Member Import | Developer Superadmin | Society-code prerequisite, XLSX/date upload, read-only preview, totals, paged members, warnings and rejected rows, expiry and explicit confirmation. |
| Financial Records → Transactions | Admin / Developer Superadmin | Open an entry and correct category, amount, date, reference and payment method with an optional audit reason. Version conflicts require refresh. |

The existing green, gold and cream theme, headings, cards, tables, buttons, navigation and pagination are reused. Member self-service correction requests remain available from Profile, with Supervisor review wording.

## Contract details

- Editable member imports require the backend's `/previews/{previewId}/revalidate` endpoint and `editableRows` response field. Edit any source row, including rejected rows, in the in-app editor. Save reruns validation across the entire batch and refreshes the summary, warnings, totals and confirmation token. Confirmation is blocked while the editor is open and acknowledgement resets after saving. Failed saves retain the draft; cancel discards local edits. Existing previews without source rows must be uploaded again to enable editing. Deploy the backend first; the original XLSX remains unchanged.
- Warning and rejected-row summary tables each provide a direct **Edit and revalidate** action. Both open the same editor using that exact source row, including rows outside the current page of the main review table. After corrections, **Save and revalidate** calls the revalidation endpoint and refreshes both summaries. Actions remain visible but disabled when their source data is missing or the preview has expired; post-import summaries do not offer preview edits.
- The editor validates inputs as they change: names, template-number range/duplicates, email/phone formats and same-preview conflicts, nonnegative balances with decimal(18,2) precision, and enrolment month/year. Invalid supplied values block saving; unknown optional contacts/dates and incomplete names can remain warnings. Global registration conflicts are rechecked on Save and revalidate. The enrolment control uses a native month/year picker, serializes MM/YYYY for the API, and supports explicit clearing. Warning/rejection badges expose the full messages on hover, keyboard focus or tap, including inside scrolling tables.
- Membership-number labels use the numeric template suffix (`ONWOO-000001` → `1`) for all roles except Developer Superadmin. Upload previews, warnings and rejection tables always use the numeric template label. API payloads, searches and record identifiers retain their original values. Existing unprefixed labels, including their leading zeros, remain unchanged.
- The display label is **Enrolment date**, represented as month/year. API fields remain `joiningMonth`, `joiningYear` and `hasJoiningDate` for compatibility.
- Profile PATCH omits untouched values and sends explicit null only when clearing a field. The server remains authoritative for contact uniqueness, preserving a login identifier and activation restrictions.
- Account activation is determined by the backend's PIN state; an `Active` membership status alone does not establish activation.
- Correction-review responses identify requests with `requestId`.
- Member import uses `/preview`, followed by `/previews/{previewId}/confirm` with the issued token. It does not call the legacy immediate-import endpoint.
- A preview can show members and financial records that **would** be created. Only the confirmation response is the final import result. Expired and consumed previews must be generated again.
- Zero-value financial corrections are accepted only for imported opening balances. The list API does not identify imported entries, so the form explains the rule and displays the server's decision. New entries remain positive-only.
- No new environment variables or runtime dependencies are required. Continue using the existing API URL and cookie-based refresh-session configuration.

## Validation

- All Members supports server-wide name, membership-number and enrolment-date ordering in either direction. Membership number and enrolment date columns retain the role-based display rules. Members and All Members navigation badges show the selected society's unfiltered roster total, including zero.
- Societies Overview is available to Developer and Onward Superadmins, with member counts, category totals, recorded transaction totals and loan metrics, plus a full-category table mode.
- Member import closes after the first successful import and disappears from navigation. Developer Superadmin can enable another import from society management. Deploy the matching backend and apply `20261215155323_AddMemberImportAccess` first; it closes access for previously imported societies as well.
- The dashboard's Loans outstanding card exposes **Configure loan calculation** to Supervisors and both superadmin roles. Select balance categories per society, save a versioned configuration or restore Car Loan/Building Loan/Normal Loan defaults. Each positive member/category balance counts as one active loan. The dashboard and societies overview refresh from the backend calculation; repayment rate remains a separate loan-book metric. Deploy the additional `AddSocietyLoanBalanceSettings` migration before this UI.
- `npm ci`
- `npm test`: profile PATCH semantics, enrolment formatting, full-name validation, first-time credentials, import preview/confirmation payloads, correction filters, request IDs, financial version/reason/zero payloads and navigation permissions.
- `npm run build`
- ESLint for changed source and test files.
- Browser checks using isolated API fixtures: Admin filtering and approval routing, Supervisor comparison/approval, import preview and one confirmation, stale financial correction, and a 390px mobile viewport.

For deployment acceptance, repeat the workflows against a staging instance running PR #79. Include missing contacts, last-login-identifier protection, duplicate contacts, expired/consumed previews, an already activated member and a version conflict caused by another officer.
