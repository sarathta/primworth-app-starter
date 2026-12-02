# Primworth application starter kit

Build a platform application **without the platform**. This folder runs on its own — a small
stand-in host, a small stand-in UI shell, and a seeded database — and everything you write in it is
already in the shape the platform expects. When you hand it back, integration is one script.

No platform source is in this folder. What is here mirrors the platform's *contracts*: the same
interfaces, the same namespaces, the same folder layout, the same API client. Code you write here
compiles and runs unchanged inside the platform.

```
primworth-app-starter/
├── app.manifest.json          the one file that describes your app to the platform
├── backend/
│   ├── PrimworthApp.sln
│   ├── Platform.Sdk/          the platform's contracts (interfaces, envelope, attribute) — read-only
│   ├── Platform.DevHost/      runnable stand-in: dev login, tenant header, provisioning, Swagger
│   └── Apps.RawMaterialPlanner/   ← YOUR CODE. Folder layout identical to the platform's.
├── frontend/
│   ├── src/api.ts  auth.ts  types.ts    the platform's client contract — read-only
│   ├── src/components/  src/styles/     the platform's own shell, login, components and CSS — read-only
│   └── src/pages/raw-material-planner/  ← YOUR CODE, plus src/services/… and src/types/…
├── db/                        Postgres with the platform's core tables, seeded
├── tools/
│   ├── integrate.ps1          copy the app into the platform repos and register it
│   └── new-app.ps1            create a fresh kit for the next application
└── templates/app-skeleton/    what new-app.ps1 renders
```

## Run it

Prerequisites: .NET 8 SDK, Node 20+, and PostgreSQL — either Docker Desktop (step 1 below) or a
local PostgreSQL 14+ installation (see *Without Docker*).

```bash
# 1. database — Postgres on port 5440 with the platform's core tables and sample data
docker compose -f db/docker-compose.yml up -d

# 2. API — provisions your app's tables into the sample project on startup, then serves it
dotnet run --project backend/Platform.DevHost -- --environment Development
#    → http://localhost:9950/swagger

# 3. UI
cd frontend && npm install && npm run dev
#    → http://localhost:5175   sign in as dev@local / dev
```

### Without Docker

Docker only supplies a PostgreSQL with the sample tables loaded. Any PostgreSQL 14+ works:

```powershell
# creates the database and loads db/init/01_platform_core.sql (needs psql on PATH)
.\db\setup-local.ps1 -PgHost localhost -Port 5432 -User postgres -Database primworth_dev
```

or by hand: `createdb primworth_dev` then `psql -d primworth_dev -f db/init/01_platform_core.sql`.
Then point the dev host at it — edit `ConnectionStrings:DBConnection` in
`backend/Platform.DevHost/appsettings.json`, or set it for the session:

```powershell
$env:ConnectionStrings__DBConnection = 'Host=localhost;Port=5432;Database=primworth_dev;Username=postgres;Password=...;Include Error Detail=true'
dotnet run --project backend/Platform.DevHost -- --environment Development
```

The init script expects an empty database; to start over, drop it and run the setup again.

The dev user is a super admin (every permission passes). To test permission gating, set
`Dev:Permissions` in `backend/Platform.DevHost/appsettings.json` to a list of codes.

## Where things go — and why it matters

| You are writing… | Put it in | It lands in the platform at |
|---|---|---|
| a controller | `backend/Apps.X/Controllers/X/` | `Controllers/X/` |
| SQL | `backend/Apps.X/Queries/X/` | `Queries/X/` |
| a model / DTO | `backend/Apps.X/Models/X/` | `Models/X/` |
| a repository | `backend/Apps.X/Repository/X/` | `Repository/X/` |
| a repository interface | `backend/Apps.X/IRepository/` | `IRepository/` |
| a page | `frontend/src/pages/x/` | `src/pages/x/` |
| API calls | `frontend/src/services/x.ts` | `src/services/x.ts` |
| types | `frontend/src/types/x.ts` | `src/types/x.ts` |

Same paths, same namespaces (`Primworth_API.*`), same relative imports. That is the whole trick:
`integrate.ps1` copies folders; it never edits your code.

## The eight rules

1. **Your tables are created by your provisioner**, idempotently, in the tenant schema. No
   `project_id` columns — the schema is the scope. Never in `public`.
2. **One database.** No connection string of your own; `DapperContext` is given to you.
3. **Dapper and SQL.** No Entity Framework.
4. **Context comes from the platform.** Project from the `X-Project-Id` header (the API client sends
   it), user from the token. Read them only through your `SchemaContext` class.
5. **Use platform masters; never duplicate them.** Grades = `gm_grade`, facilities = sub-projects,
   equipment = `sp_equipment_instance`. Add only what the platform lacks.
6. **Declare permissions** in the manifest; enforce with `[RequiresPermission("CODE")]`.
7. **UI lives in the shell, and looks like the platform.** The kit ships the platform's real
   login, header, sidebar, stylesheets and shared components at their own paths. Build pages with
   those — `SystemField`, `SystemConfirmDialog`, `ConfirmDialog`, `Pagination`, and the classes
   `page-header`, `card`, `form-grid`, `system-table`, `btn btn--primary` — and call the API only
   through `authGet/authPost/…` from `api.ts`. No Tailwind, no second UI library. Routes and menu
   come from the manifest.
8. **Runs inside the site EXE.** No external service.

Naming: tables `<prefix>_singular_name`; keys `<entity>_id bigint GENERATED ALWAYS AS IDENTITY`;
audit `created_by/created_on/updated_by/updated_on`; flags `is_active`, `is_deleted`; constraints
`pk_ fk_ uq_ ck_`; permission codes four uppercase letters; routes `api/<kebab-app>/<resource>`.

## The one platform constraint

Equipment instances live only in **sub-project** schemas. A project-scoped table cannot foreign-key
to them. Store `sub_project_id` (a real FK) plus `equipment_instance_id` (plain bigint) and validate
the pair in the repository via `SchemaContext.SubProjectSchemaAsync`. Do not add an equipment table.

## Handing it back

1. Run `CHECKLIST.md` against your code.
2. Send the folder (without `bin/`, `obj/`, `node_modules/`).
3. Primworth runs `tools/integrate.ps1 -BackendRepo … -FrontendRepo …`, restarts the API, and maps
   the application to a project. Done.

## Starting the next application

```powershell
tools/new-app.ps1 -Name "Digital Log Book" -Key digital_log_book -Prefix dlb_ -Scope Project `
                  -Short Dlb -Perm DLB -Out ..\primworth-app-digital-log-book
```

That renders a fresh kit — same SDK, host, shell and database — with a one-table skeleton app in
the right shape, ready to hand to a developer.

## Quick start — run API and UI

From the project root `primworth-app-starter`. Use two terminals.

### 1. API (http://localhost:9950)

If Postgres is on the usual local port **5432** (not Docker’s 5440), set the connection string
first. Replace `Level2` with your `postgres` password if it differs.

```powershell
cd D:\app-starter-2026-09-23\primworth-app-starter

$env:ConnectionStrings__DBConnection = 'Host=localhost;Port=5432;Database=primworth_dev;Username=postgres;Password=Level2;Include Error Detail=true'

dotnet run --project backend/Platform.DevHost -- --environment Development
```

- Swagger: http://localhost:9950/swagger  
- MMS also needs the `DigitalApps` database (see `DigitalAppsConnection` in `backend/Platform.DevHost/appsettings.json`).

### 2. UI (http://localhost:5175)

```powershell
cd D:\app-starter-2026-09-23\primworth-app-starter\frontend

npm install
npm run dev
```

Sign in as `dev@local` / `dev`.
