// ─── User Models ──────────────────────────────────────────────────────────

export interface User {
  userid?: number;
  username?: string;
  isSpecialUser?: boolean;
  isSuperAdmin?: boolean;
  IsSuperAdmin?: boolean;
  IsSpecialUser?: boolean;
  token?: string;
  expiration?: string;

  id?: string;
  displayName?: string;
  mail?: string;
  userPrincipalName?: string;
  accessToken?: string;
  tenantId?: string;
  enterprises?: string[];
  selectedEnterprise?: string;
  selectedEnterpriseId?: string;
}

