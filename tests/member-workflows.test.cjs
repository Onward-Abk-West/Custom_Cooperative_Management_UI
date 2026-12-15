/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS test harness. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

// Compile the production modules with the installed TypeScript compiler.
// Only the transport is substituted; assertions exercise the public API helpers.
const calls = [];
const transport = Object.fromEntries(["apiGet", "apiPost", "apiPut", "apiPatch", "apiFetch"].map((method) => [method, (...args) => { calls.push({ method, args }); return Promise.resolve({ success: true }); }]));
function load(relative) {
  const filename = path.resolve(__dirname, "../src", relative);
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", source)((name) => {
    if (name === "@/lib/api-client") return transport;
    if (name.startsWith("@/")) return load(`${name.slice(2)}.ts`);
    return require(name);
  }, loaded, loaded.exports);
  return loaded.exports;
}

const { profileChanges, enrolmentDate, completeMemberName } = load("lib/member-profile.ts");
const profile = { name: "Amina Bello", email: "amina@example.test", phoneNumber: "08012345678", joiningMonth: 2, joiningYear: 2000 };

test("membership labels show template numbers for every role except Developer Superadmin", () => {
  const { formatMembershipNumber } = load("lib/membership-number.ts");
  for (const role of ["member", "admin", "supervisor", "president", "onward_superadmin", null]) {
    assert.equal(formatMembershipNumber("ONWOO-000001", role), "1");
    assert.equal(formatMembershipNumber("ONWOO-000010", role), "10");
    assert.equal(formatMembershipNumber("ONWOO-999999", role), "999999");
  }
  assert.equal(formatMembershipNumber("ONWOO-000001", "developer_superadmin"), "ONWOO-000001");
});

test("upload labels always use template numbers without changing raw or unknown identifiers", () => {
  const { formatMembershipNumber } = load("lib/membership-number.ts");
  assert.equal(formatMembershipNumber("ONWOO-000001", "developer_superadmin", true), "1");
  assert.equal(formatMembershipNumber("000001", "admin"), "000001");
  assert.equal(formatMembershipNumber("23", "admin", true), "23");
  assert.equal(formatMembershipNumber("legacy-member", "admin"), "legacy-member");
  assert.equal(formatMembershipNumber(null, "admin"), null);
});

test("society creation preserves a 50-character name and sends a separate normalized code", async () => {
  const name = "Obafemi Owode Cooperative Society".padEnd(50, "x");
  await load("lib/api/societies.ts").createSociety("umbrella-id", name, " obo ");
  assert.deepEqual(calls.at(-1).args[1], { UmbrellaId: "umbrella-id", Name: name, Code: "OBO" });
});

test("unchanged fields are omitted so PATCH cannot overwrite unrelated profile values", () => {
  assert.deepEqual(profileChanges(profile, " Amina Bello ", profile.email, profile.phoneNumber, "2000-02"), {});
  assert.deepEqual(profileChanges({ name: "Amina Bello" }, "Amina Bello", "", "", ""), {});
});
test("clearing optional fields sends explicit null while preserving untouched name", () => {
  assert.deepEqual(profileChanges(profile, profile.name, "", "", ""), { email: null, phoneNumber: null, joiningMonth: null, joiningYear: null });
});
test("enrolment changes retain the server month/year contract", () => {
  assert.deepEqual(profileChanges(profile, profile.name, profile.email, profile.phoneNumber, "2020-09"), { joiningMonth: 9, joiningYear: 2020 });
  assert.equal(enrolmentDate(9, 2020), "September 2020");
  assert.equal(enrolmentDate(null, null), "Not recorded");
});
test("name validation accepts complete names and rejects initials, digits and single names", () => {
  for (const name of ["Amina Bello", "Ọlá Adé", "Anne-Marie O'Neill"]) assert.equal(completeMemberName(name), true, name);
  for (const name of ["A Bello", "A. B.", "Bello", "Amina Bello2", ""]) assert.equal(completeMemberName(name), false, name);
});
test("first-time authentication includes the member identifier and credential", async () => {
  await load("lib/api/first-time-auth.ts").authenticateFirstTimeMember(" amina@example.test ", "temporary-secret");
  assert.deepEqual(calls.at(-1).args, ["/api/v1/auth/first-time/authenticate", { Identifier: "amina@example.test", TemporaryCredential: "temporary-secret" }, { skipAuthRetry: true }]);
});
test("preview is multipart and confirmation sends only its issued token", async () => {
  const api = load("lib/api/member-import.ts");
  await api.previewMemberImport("society", new Blob(["test"]), "2026-12-01");
  const preview = calls.at(-1);
  assert.match(preview.args[0], /societies\/society\/imports\/members\/preview$/);
  assert.equal(preview.args[1].body.get("transactionDate"), "2026-12-01");
  assert.ok(preview.args[1].body.get("file") instanceof Blob);
  await api.confirmMemberImport("society", "preview-id", "issued-token");
  assert.deepEqual(calls.at(-1).args, ["/api/v1/developer-superadmin/societies/society/imports/members/previews/preview-id/confirm", { confirmationToken: "issued-token" }]);
});

test("row revalidation sends raw corrections and the current token without altering financial precision", async () => {
  const row = { rowNumber: 4, name: "Corrected Member", membershipNumber: "7", email: "", phoneNumber: "08012345678", enrolmentDate: "02/2000", openingBalances: { Shares: "123.45", Savings: "0", Household: "" } };
  await load("lib/api/member-import.ts").revalidateMemberImport("society", "preview-id", "current-token", [row]);
  assert.deepEqual(calls.at(-1).args, ["/api/v1/developer-superadmin/societies/society/imports/members/previews/preview-id/revalidate", { confirmationToken: "current-token", rows: [row] }]);
  assert.equal(row.openingBalances.Shares, "123.45");
});
test("correction filters encode repeated issue parameters and human-readable enrolment label", async () => {
  const api = load("lib/api/profile-corrections.ts");
  await api.listProfileCorrections(2, 25, [0, 6]);
  const query = new URL(calls.at(-1).args[0], "https://test.invalid").searchParams;
  assert.deepEqual(query.getAll("issues"), ["0", "6"]);
  assert.equal(query.get("pageNumber"), "2");
  assert.equal(api.profileIssueLabel("MissingJoiningInformation"), "Missing enrolment date");
});
test("approval uses the request identifier and Admin proposals preserve omitted contacts", async () => {
  const api = load("lib/api/profile-update-requests.ts");
  await api.approveProfileUpdateRequest("request-id");
  assert.equal(calls.at(-1).args[0], "/api/v1/admin/profile-update-requests/request-id/approve");
  await api.createAdminProfileUpdateRequest("member-id", { name: "Amina Bello" });
  assert.deepEqual(calls.at(-1).args[1], { name: "Amina Bello" });
});
test("financial correction keeps zero and concurrency version and trims audit reason", async () => {
  await load("lib/api/financial-transactions.ts").updateFinancialTransactionAsAdmin("entry", "SHARES", 0, "2026-12-01", 4, "", "", " Opening balance correction ");
  assert.deepEqual(calls.at(-1).args[1], { Category: "SHARES", Amount: 0, TransactionDate: "2026-12-01", Version: 4, ReferenceNumber: null, PaymentMethod: null, CorrectionReason: "Opening balance correction" });
});
test("navigation exposes correction queues and financial writes only to intended roles", () => {
  const { navItemsForRole } = load("lib/roles.ts");
  const links = (role) => navItemsForRole(role).flatMap((item) => [item.href, ...(item.children ?? []).map((child) => child.href)]);
  assert.ok(links("supervisor").includes("/profile-requests"));
  assert.ok(!links("admin").includes("/profile-requests"));
  assert.ok(links("admin").includes("/profile-corrections"));
  assert.ok(!links("member").includes("/profile-corrections"));
  assert.ok(links("admin").includes("/financial-records/transactions"));
});
