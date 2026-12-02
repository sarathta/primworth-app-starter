# Merge checklist — Raw Material Planner

A reviewer ticks every line. Any "no" blocks the merge.

## Database
- [ ] Every table is created by `RmpProvisioner.ProvisionAsync` with `CREATE TABLE IF NOT EXISTS` — running provisioning twice changes nothing.
- [ ] Every table name starts with `rmp_` and is singular.
- [ ] Every table has `pk_`, audit columns (`created_by/created_on/updated_by/updated_on`), and `is_active`; reference tables also have `is_deleted`.
- [ ] Every `*_id` column is either a primary key, a foreign key, or documented as a cross-schema reference validated in code.
- [ ] No table duplicates a platform master: no grades, facilities, equipment, users, roles, projects inside `rmp_*`.
- [ ] Seeds use `INSERT … WHERE NOT EXISTS`, never `DELETE` / `TRUNCATE`.
- [ ] Every table has a `COMMENT ON TABLE` in the `{"n":"…","d":"…"}` format so it reads properly in Masters.
- [ ] `DescribeMastersUiRules` lists every table: reference data editable, operational data not.

## Backend
- [ ] Every controller is under `Controllers/RawMaterialPlanner/`, routed `api/raw-material-planner/…`, and carries `[Authorize]` and `[RequiresPermission(...)]`.
- [ ] No `[AllowAnonymous]`.
- [ ] Schema comes from `IRmpSchemaContext`; no controller or repository reads `X-Project-Id` itself.
- [ ] No second `DbContext`, no connection string, no Entity Framework.
- [ ] SQL lives in `Queries/RawMaterialPlanner/`; the only interpolation is `{schema}`.
- [ ] Failures return real status codes (`404`, `400`, `409`, `500`) — never `200` with `Success=false`.
- [ ] Exception text is logged, not returned to the client.
- [ ] No `.Result` / `.Wait()`; no empty `catch`.
- [ ] No file over 500 lines.
- [ ] Registration is the three lines in the `Program.cs` snippet — nothing else touched.
- [ ] Permission codes exist in `ModulePermissionSeeder` and match what the frontend checks.

## Frontend
- [ ] All pages under `src/pages/raw-material-planner/`, all API calls in `src/services/rawMaterialPlanner.ts`.
- [ ] Only `authGet/authPost/authPut/authDelete` from `src/api.ts` are used — no `fetch`, no `axios`, no hand-built headers.
- [ ] Pages use the platform's components and stylesheet classes only — no Tailwind, no PrimeReact / MUI / other UI library; any app-specific CSS is one file under `src/styles/`.
- [ ] Routes nested under the single `raw-material-planner` route in `App.tsx`.
- [ ] One sidebar entry, gated on the mapped application and `RMPL`.
- [ ] No `any`, no `@ts-ignore`, no `console.log`, no hardcoded URLs.
- [ ] No file over 800 lines.

## Repo hygiene
- [ ] No secrets, dumps, `.env` or build output in the diff.
- [ ] Provisioned a fresh project end-to-end on a clean database and attached the screenshot.
