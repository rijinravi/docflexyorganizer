// ─── User Models ──────────────────────────────────────────────────────────

export interface AzureUser {
  id: string;
  displayName: string;
  mail: string;
  userPrincipalName: string;
  accessToken?: string;
  tenantId?: string;
  enterprises?: string[];
  selectedEnterprise?: string;
  enterpriseProfiles?: { enterprise: string; profiles: UserProfile[] }[];
}

export interface UserProfile {
  userEmail: string;
  tenantID: string;
  country: string;
  createdAt: string;
}
