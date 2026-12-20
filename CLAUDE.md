# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm start          # Dev server at http://localhost:4200
npm run build      # Production build → dist/pmweb/browser/
npm test           # Karma + Jasmine unit tests
npm run watch      # Dev build with file watching

# Docker
docker-compose up pmweb-dev   # Dev container, port 4200, hot reload via volume mount
docker-compose up pmweb       # Production container (Nginx), port 8080
```

No ESLint config is present. TypeScript strict mode enforces type safety at build time.

To run a single test file: `ng test --include='**/appointment.service.spec.ts'`

## Stack

Angular 19 (standalone components) · MSAL Angular 3 (Azure Entra ID) · PrimeNG 19 (Aura theme) · Tailwind CSS 3 · RxJS 7 · Karma/Jasmine

## Architecture

### Bootstrap & Runtime Config

`main.ts` fetches `/assets/data/config.json` before bootstrapping, storing the result in `window['APP_CONFIG']`. This is how production injects API URLs and Azure credentials at runtime (via Kubernetes ConfigMap) without rebuilding the image. `environment.ts` reads from `window['APP_CONFIG']` with fallbacks for local dev.

### Authentication Flow

`AuthService` wraps MSAL. On app load the auth guard calls `initializeAuth()` to rehydrate MSAL state from `localStorage` (MSAL persists tokens there). Protected routes use `authGuard` (functional guard). The login page triggers a popup via `loginWithAzure()`, then fetches the user's enterprise list from the backend API and stores the full `AzureUser` object to `localStorage` as `CurrentUser`.

### HTTP Interceptors (applied globally)

Two functional interceptors registered in `app.config.ts`:

- **`authInterceptor`** — attaches `Authorization: Bearer <token>` from `localStorage` only to requests targeting `graph.microsoft.com`
- **`lookupBodyInterceptor`** — auto-injects `tenantId`, `userEmail`, and `enterprise` into POST/PUT/DELETE request bodies from `CurrentUser` in `localStorage`. This means backend calls never need these fields passed manually.

### Enterprise Switching

When the user selects a different enterprise in the header dropdown, `HeaderComponent` calls `authService.updateEnterprises()`, which emits on `enterpriseChanged$` (a `Subject`). Components that need to reload on enterprise change (e.g., `AccountInfoComponent`, `AppComponent`) subscribe to this observable.

### API Layer

`ApiService` is the single HTTP client. It exposes typed `postShared`/`getShared` for the shared microservice and generic `get`/`post`/`put`/`delete` helpers. It also holds a `bypassedClient` (`HttpClient` without interceptors) for calls that must not receive the injected body fields.

`AppointmentService` uses `forkJoin` to parallel-fetch lookup data (resources, locations, categories) and falls back to local JSON files in `src/assets/data/` if any API call fails.

### Routing & Lazy Loading

```
/login          → LoginComponent (public)
/appointments   → SchedulerComponent (lazy, guarded)
/account-info   → AccountInfoComponent (lazy, guarded)
**              → redirect to /login
```

All routes under the shell (protected layout) are lazy-loaded via `loadComponent()`.

### State Management

No NgRx. State lives in `AuthService` BehaviorSubjects (`currentUser$`, `isAuthenticated$`) and `localStorage`. The scheduler uses a `Subject` + `switchMap` pattern to cancel in-flight requests when filters change.

### Theming

`app.config.ts` defines a custom PrimeNG preset (`MedEvolveTheme`) extending Aura with a teal primary color (`#00878a`). Tailwind's `preflight` is disabled to avoid conflicts with PrimeNG base styles.

## UI & Styling Standards

### CSS / Tailwind
- **Use Tailwind CSS utilities for all layout and styling.** Avoid writing custom CSS classes unless Tailwind genuinely cannot express the requirement (e.g., PrimeNG deep-pierce overrides, pseudo-class active states with border indicators).
- **Custom class prefix: `.md-`** — if a custom class is truly needed, name it `.md-something`. Never use feature-scoped prefixes (`.ai-`, `.appt-`, etc.).
- **Minimum font size: 12px.** Never use a font size below `0.857rem` (= 12px at the app's `html { font-size: 14px }` base). In Tailwind this means `text-[0.857rem]` or larger — do not use `text-xs` (10.5px), `text-[0.75rem]`, `text-[0.72rem]`, `text-[0.8125rem]`, etc.

### PrimeNG
- Use `styleClass="w-full"` on `p-select` — never bind `[style]` or `style=` directly on PrimeNG components (causes Angular strict-mode type errors).
- Always set `appendTo="body"` on `p-select` and overlay components to avoid z-index clipping.

### Form Fields (established pattern — match across all pages)
- Field wrapper: `flex flex-col gap-1`
- Label: `text-[0.857rem] font-semibold text-gray-600` — Title Case, no uppercase transform
- Text input: `class="w-full md-input text-sm"` with `pInputText` directive
- Readonly input: add `md-input--ro` class and `readonly` attribute
- Dropdown: `<p-select styleClass="w-full" appendTo="body" />`

## Key File Locations

| Concern | File |
|---|---|
| Runtime config loading | `src/main.ts` |
| App providers & theme | `src/app/app.config.ts` |
| Routes | `src/app/app.routes.ts` |
| Azure/MSAL config & scopes | `src/app/core/config/azure.config.ts` |
| Auth service (user state) | `src/app/services/auth.service.ts` |
| HTTP wrapper | `src/app/services/api.service.ts` |
| Token interceptor | `src/app/core/interceptors/auth.interceptor.ts` |
| Auto-body interceptor | `src/app/core/interceptors/lookup-body.interceptor.ts` |
| Data models | `src/app/features/appointments/models/appointment.model.ts` |
| Mock/fallback data | `src/assets/data/` |
| Nginx SPA config | `nginx.conf` |
