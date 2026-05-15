/**
 * Azure Entra ID Configuration
 * 
 * This file contains the Azure application credentials and MSAL configuration.
 * These values are injected at runtime from the ConfigMap.
 * 
 * To get these credentials:
 * 1. Go to Azure Portal (https://portal.azure.com)
 * 2. Navigate to Azure Entra ID > App registrations
 * 3. Select your application
 * 4. Copy the Client ID and Tenant ID from Overview tab
 */

declare global {
  interface Window {
    APP_CONFIG?: {
      apiBaseUrl?: string;
      userProfileApiHost?: string;
      azureTenantId?: string;
      azureClientId?: string;
      azureRedirectUri?: string;
      redirectUriConfig?: {
        localhost: string;
        default: string;
      };
    };
  }
}

// Option 1: SINGLE TENANT (only your organization can sign in)
const SINGLE_TENANT_CONFIG = {
  tenantId: 'e99855c3-aadc-4d98-a154-b73db5955909',  // Your specific tenant ID
};

// Option 2: MULTI-TENANT (any organization can sign in)
const MULTI_TENANT_CONFIG = {
  tenantId: 'common',  // Allows any Azure AD organization
};

// SELECT YOUR TENANT MODE HERE
const ACTIVE_TENANT_CONFIG = MULTI_TENANT_CONFIG;

// Default redirect URI configuration (fallback if ConfigMap doesn't provide it)
const DEFAULT_REDIRECT_URI_CONFIG = {
  localhost: 'http://localhost:4200',
  default: 'https://pmweb.jividev.com',
};

// ============================================================================
// Redirect URI Configuration by Environment
// ============================================================================
// Read from ConfigMap if available, otherwise use defaults
const getRedirectUriConfig = () => {
  return window['APP_CONFIG']?.redirectUriConfig || DEFAULT_REDIRECT_URI_CONFIG;
};

// ============================================================================
// Azure Application Configuration - Read from window.APP_CONFIG
// ============================================================================

// Determine the redirect URI based on environment
const getRedirectUri = (): string => {
  // If provided via ConfigMap, use it
  if (window['APP_CONFIG']?.azureRedirectUri) {
    return window['APP_CONFIG'].azureRedirectUri;
  }

  if (typeof window === 'undefined') {
    return getRedirectUriConfig().default;
  }
  
  const { hostname } = window.location;
  
  // If running on localhost (local development)
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return getRedirectUriConfig().localhost;
  }
  
  // For all other environments (K8s, production, etc.)
  return getRedirectUriConfig().default;
};

export const AZURE_CONFIG = {
  // Azure AD Tenant ID - Read from ConfigMap or use default
  tenantId: window['APP_CONFIG']?.azureTenantId || ACTIVE_TENANT_CONFIG.tenantId,
  
  // Application (Client) ID - Read from ConfigMap or use default
  clientId: window['APP_CONFIG']?.azureClientId || 'fe4cd3af-0b6b-4fc5-a321-6c4d46e5cc73',
  
  // Redirect URI - Dynamically determined based on deployment environment
  redirectUri: getRedirectUri(),
  
  // Post logout redirect URI (optional)
  postLogoutRedirectUri: `${getRedirectUri()}/login`
};

/**
 * MSAL (Microsoft Authentication Library) Configuration
 * This configuration is used by Azure's official Angular SDK
 */
export const MSAL_CONFIG = {
  auth: {
    clientId: AZURE_CONFIG.clientId,
    authority: `https://login.microsoftonline.com/${AZURE_CONFIG.tenantId}`,
    redirectUri: AZURE_CONFIG.redirectUri,
    postLogoutRedirectUri: AZURE_CONFIG.postLogoutRedirectUri
  },
  cache: {
    cacheLocation: 'localStorage', // Browser's local storage for token caching
    storeAuthStateInCookie: false
  }
};

/**
 * Microsoft Graph API Scopes
 * Define the permissions required by your application
 * See: https://docs.microsoft.com/en-us/graph/permissions-reference
 */
export const GRAPH_SCOPES = {
  // Required scopes for user authentication
  authScopes: ['openid', 'profile', 'email', 'offline_access'],
  
  // User.Read scope to read user profile
  userRead: ['User.Read'],
  
  // Combine all required scopes
  allScopes: ['openid', 'profile', 'email', 'offline_access', 'User.Read']
};

/**
 * Microsoft Graph Endpoints
 * API endpoints used to fetch user information
 */
export const GRAPH_ENDPOINTS = {
  // Get current user profile information
  me: 'https://graph.microsoft.com/v1.0/me',
  
  // Get user with specific properties
  meWithSelect: 'https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName,id',
  
  // Get organization information
  organization: 'https://graph.microsoft.com/v1.0/organization'
};

/**
 * Login Request Configuration
 * Configuration for the Azure AD login popup
 * 
 * prompt options:
 * - 'select_account': Shows account selection dialog (required for multi-tenant accounts)
 * - 'login': Always shows login prompt
 * - 'consent': Shows consent screen
 * - 'none': No prompt (uses cached token if available)
 */
export const LOGIN_REQUEST = {
  scopes: GRAPH_SCOPES.allScopes,
  // Force account selection dialog - allows user to choose between multiple accounts/tenants
  prompt: 'select_account'
};

/**
 * Silent Token Request Configuration
 * Configuration for acquiring tokens silently
 */
export const SILENT_REQUEST = {
  scopes: GRAPH_SCOPES.allScopes,
  forceRefresh: false
};
