import { environment } from '../../../environments/environment';

/**
 * Central API configuration — all base URLs come from the environment file.
 * Switch between dev / prod by using Angular's file-replacement in angular.json.
 */
export const API_CONFIG = {
  /** Base URL for the shared microservice (resources, locations, categories, auth) */
  userProfileApiHost: environment.userProfileApiHost,

  /** Base URL for the primary REST API */
  apiBaseUrl: environment.apiBaseUrl,
};