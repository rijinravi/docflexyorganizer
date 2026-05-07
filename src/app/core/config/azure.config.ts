/**
 * Azure Entra ID Configuration
 * 
 * This file contains the Azure application credentials and MSAL configuration.
 * Update the values below with your Azure AD application details from Azure Portal.
 * 
 * To get these credentials:
 * 1. Go to Azure Portal (https://portal.azure.com)
 * 2. Navigate to Azure Entra ID > App registrations
 * 3. Select your application
 * 4. Copy the Client ID and Tenant ID from Overview tab
 * 5. Go to Certificates & secrets and create a client secret for web apps
 *    (Note: Client secret is only needed for backend/server-side auth)
 * 
 * MULTI-TENANT SUPPORT:
 * - For single-tenant (only your organization): Use your specific Tenant ID
 * - For multi-tenant (any organization): Use 'common' or 'organizations'
 */

// ============================================================================
// CONFIGURATION: Choose Single or Multi-Tenant
// ============================================================================

// Option 1: SINGLE TENANT (only your organization can sign in)
const SINGLE_TENANT_CONFIG = {
  tenantId: 'e99855c3-aadc-4d98-a154-b73db5955909',  // Your specific tenant ID
};

// Option 2: MULTI-TENANT (any organization can sign in)
const MULTI_TENANT_CONFIG = {
  tenantId: 'common',  // Allows any Azure AD organization
  // Alternative: tenantId: 'organizations',  // Only allows work/school accounts
};

// ============================================================================
// SELECT YOUR TENANT MODE HERE
// ============================================================================
// Change ACTIVE_TENANT_CONFIG to switch between single and multi-tenant
//const ACTIVE_TENANT_CONFIG = SINGLE_TENANT_CONFIG;
 const ACTIVE_TENANT_CONFIG = MULTI_TENANT_CONFIG;  // Uncomment for multi-tenant
// ============================================================================

// Azure Application Configuration
// Determine the redirect URI based on environment
const getRedirectUri = (): string => {
  if (typeof window === 'undefined') {
    return 'http://pmweb-service.pmweb.svc.cluster.local';
  }
  
  const { protocol, hostname } = window.location;
  
  // If running in Kubernetes cluster, use service DNS
  if (hostname.includes('svc.cluster.local') || hostname.includes('service.')) {
    return `${protocol}//${hostname}`;
  }
  
  // If localhost, use localhost for development
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return 'http://localhost:4200';
  }
  
  // For production domains, use the current origin
  return window.location.origin;
};

export const AZURE_CONFIG = {
  // Azure AD Tenant ID - Navigate to Azure Entra ID > Overview in Azure Portal
  tenantId: ACTIVE_TENANT_CONFIG.tenantId,
  
  // Application (Client) ID - Found in App registration > Overview
  clientId: 'fe4cd3af-0b6b-4fc5-a321-6c4d46e5cc73',
  
  // Redirect URI - Must match the configured redirect URI in Azure Portal
  // Dynamically determined based on deployment environment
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
