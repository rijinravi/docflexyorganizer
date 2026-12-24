# DocFlexly - Document Management Platform

This is an Angular 19 application with **Azure Entra ID Authentication** implementation. The project provides a secure login system using Microsoft's Azure Entra ID (formerly Azure AD).

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 19.2.24.

---

## 🔐 Azure Entra ID Authentication

This project implements OAuth 2.0 authentication using **Microsoft Authentication Library (MSAL)** to authenticate users with Azure Entra ID. Users can sign in using their Microsoft/organizational credentials.

### Key Features
- Azure Entra ID (Azure AD) OAuth 2.0 authentication
- MSAL Browser integration for client-side authentication
- Automatic user profile fetching from Microsoft Graph API
- Access token management and caching
- Silent token refresh capability
- Secure logout handling

---

## 📋 Azure Configuration

### Where Azure Credentials Are Stored

**File Location:** `src/app/config/azure.config.ts`

This configuration file contains:
- **Tenant ID** - Your Azure Entra ID tenant identifier
- **Client ID** - Your Azure application's client identifier
- **Redirect URI** - The callback URL after authentication
- **Graph API Scopes** - Required permissions for user operations
- **Graph API Endpoints** - Microsoft Graph endpoints for API calls

### Configuration Details

```typescript
// src/app/config/azure.config.ts
export const AZURE_CONFIG = {
  tenantId: 'YOUR_TENANT_ID_HERE',      // Azure Entra ID tenant ID
  clientId: 'YOUR_CLIENT_ID_HERE',      // Application (Client) ID
  redirectUri: 'http://localhost:4200',  // Development URL
  postLogoutRedirectUri: 'http://localhost:4200/login'
};
```

### How to Get Azure Credentials

1. Go to [Azure Portal](https://portal.microsoft.com)
2. Navigate to **Azure Entra ID** → **App registrations**
3. Create a new application registration or select existing one
4. Copy the **Client ID** (Application ID) from Overview tab
5. Copy the **Tenant ID** from Overview tab
6. Configure **Redirect URIs** under Authentication:
   - Development: `http://localhost:4200`
   - Production: `https://yourdomain.com`

### OAuth 2.0 Configuration

**Authorization Endpoint:** `https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/authorize`

**Token Endpoint:** `https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/token`

**Graph API Base URL:** `https://graph.microsoft.com/v1.0`

---

## 📁 Files Added/Modified

### ✨ NEW FILES

1. **`src/app/config/azure.config.ts`** (NEW)
   - Azure Entra ID configuration
   - MSAL configuration  
   - Microsoft Graph API scopes and endpoints
   - OAuth 2.0 settings
   - **Stores:** Azure credentials (Tenant ID, Client ID, Redirect URIs)

### 🔄 MODIFIED FILES

1. **`src/app/services/auth.service.ts`** (MODIFIED)
   - Implements Azure Entra ID authentication using MSAL
   - Methods added:
     - `initializeAuth()` - Initialize authentication and handle redirects
     - `loginWithAzure()` - Trigger Azure AD login popup
     - `fetchUserProfile()` - Get user info from Microsoft Graph API
     - `acquireTokenSilently()` - Silent token refresh
     - `getCurrentUser()` - Get cached user from localStorage
     - `getAccessToken()` - Get current access token
     - `isAuthenticated()` - Check authentication status
     - `logout()` - Sign out from Azure AD
   - User interface: `AzureUser` with fields (id, displayName, mail, userPrincipalName, accessToken)
   - Reactive state management using RxJS BehaviorSubject

2. **`src/app/components/login/login.component.ts`** (MODIFIED)
   - Updated to use Azure Entra ID authentication
   - Replaced hardcoded credentials with Azure login
   - Added error handling and loading state
   - Methods updated:
     - `loginWithMicrosoft()` - Now triggers Azure AD popup instead of API call
     - `initializeAuth()` - Called on component init to handle auth redirects
   - New properties: `isLoading`, `errorMessage` for better UX

3. **`src/app/app.config.ts`** (MODIFIED)
   - Added HttpClient configuration with interceptor setup
   - Added comments for Azure token interceptor setup
   - Configured for Azure authentication integration

4. **`package.json`** (MODIFIED)
   - Added `@azure/msal-browser@^3.15.0` - Microsoft Authentication Library for browsers
   - Added `@azure/msal-angular@^3.1.0` - MSAL Angular wrapper

---

## 🔄 Authentication Flow

```
1. User clicks "Sign in with Microsoft" button
   ↓
2. Login popup opens with Azure AD login page
   ↓
3. User enters credentials
   ↓
4. Azure AD redirects back with authorization code
   ↓
5. MSAL exchanges code for access token
   ↓
6. App fetches user profile from Microsoft Graph API
   ↓
7. User data stored in localStorage
   ↓
8. User navigated to dashboard
```

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v18 or higher)
- Angular CLI
- Azure Entra ID access (to register an application)

### Installation

1. Clone the repository
```bash
git clone <repository-url>
cd docflexly
```

2. Install dependencies
```bash
npm install
```

3. **Configure Azure Credentials:**
   - Open `src/app/config/azure.config.ts`
   - Replace `YOUR_TENANT_ID_HERE` with your Azure Tenant ID
   - Replace `YOUR_CLIENT_ID_HERE` with your Application Client ID

4. Start the development server
```bash
npm start
# or
ng serve
```

5. Open browser and navigate to `http://localhost:4200`

### Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

---

## 🏗️ Project Structure

```
src/
├── app/
│   ├── config/
│   │   └── azure.config.ts              [NEW] Azure & MSAL configuration
│   ├── components/
│   │   ├── dashboard/
│   │   │   └── dashboard.component.ts
│   │   └── login/
│   │       ├── login.component.ts       [MODIFIED] Azure login
│   │       ├── login.component.html
│   │       └── login.component.css
│   ├── services/
│   │   ├── auth.service.ts              [MODIFIED] Azure authentication
│   │   ├── api.service.ts
│   │   └── global.service.ts
│   ├── app.config.ts                    [MODIFIED] HttpClient setup
│   ├── app.component.ts
│   └── app.routes.ts
└── ...
```

---

## 🔑 Environment Configuration

### Development
- Tenant ID: Set in `azure.config.ts`
- Client ID: Set in `azure.config.ts`
- Redirect URI: `http://localhost:4200`

### Production
Update the following in `src/app/config/azure.config.ts`:
```typescript
redirectUri: 'https://yourdomain.com'
postLogoutRedirectUri: 'https://yourdomain.com/login'
```

And register these URIs in Azure Portal under App Registration → Authentication.

---

## 📦 Dependencies Added

| Package | Version | Purpose |
|---------|---------|---------|
| @azure/msal-browser | ^3.15.0 | Core MSAL library for browser |
| @azure/msal-angular | ^3.1.0 | Angular wrapper for MSAL |

---

## 💾 Data Storage

- **User Profile:** Stored in `localStorage` under key `CurrentUser`
- **Access Token:** Cached in MSAL's token cache (browser localStorage)
- **Authorization State:** Stored during OAuth 2.0 flow

---

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building
    
To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Karma](https://karma-runner.github.io) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

---

## 📚 Additional Resources

- [Microsoft Authentication Library (MSAL)](https://github.com/AzureAD/microsoft-authentication-library-for-js)
- [MSAL Angular Documentation](https://github.com/AzureAD/microsoft-authentication-library-for-js/tree/dev/lib/msal-angular)
- [Azure Entra ID Documentation](https://learn.microsoft.com/en-us/entra/identity/)
- [Microsoft Graph API Documentation](https://docs.microsoft.com/en-us/graph)
- [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli)

---

## 🔐 Security Notes

1. **Never commit Azure credentials to version control**
   - Use environment variables in production
   - Keep `YOUR_CLIENTID_HERE` and `YOUR_TENANT_ID_HERE` safe

2. **Access tokens are sensitive**
   - They are stored in browser localStorage
   - Consider using secure storage for enhanced security
   - Implement token refresh automatically before expiry

3. **CORS Configuration**
   - Ensure Microsoft Graph API calls are properly configured
   - Use appropriate CORS headers

4. **Redirect URIs**
   - Only register legitimate URIs in Azure Portal
   - Use HTTPS in production

---

## 📝 License

This project is private and proprietary.

