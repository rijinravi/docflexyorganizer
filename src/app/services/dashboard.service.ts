import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpEvent } from '@angular/common/http';
import { Observable, BehaviorSubject } from 'rxjs';
import { environment } from '../../environments/environment';

export interface GlobalSearchPayload {
  departmentIds: number[];
  fileTitle?: string;
  fileNotes?: string;
  fileContent?: string;
  fromDate?: string;
  toDate?: string;
  pageNumber: number;
  pageSize: number;
}

export interface Department {
  DepartmentId: number;
  DepartmentName: string;
  DepartmentColor: string;
  IsActive: boolean;
  CreatedDate: string;
  EnterpriseId: number;
  EnterpriseName: string;
  TotalStorageBytes?: number;
  TotalStorageMB?: number;
  DocumentCount?: number;
}

export interface FileContent {
  FileContentID: number;
  FileTitle: string;
  FilePageCount: number;
  FileSizeKB: number;
  DepartmentId?: number;
  DepartmentID?: number;
  DepartmentName?: string;
}

export interface FileResponse {
  TotalRecords: number;
  TotalDocumentPages: number;
  PageNumber: number;
  PageSize: number;
  TotalPages: number;
  Files: FileContent[];
}

export interface FileContentDataResponse {
  FileContentID: number;
  FileTitle: string;
  FilePath: string;
  FileSize: string;
  FilePageCount: number | null;
  DepartmentId: number;
  CreatedDate: string;
  HasContent: boolean;
}

export interface DocumentVersionHistoryItem {
  VersionNumber: number; IsCurrent: boolean; FilePath: string; FileSize: string | null;
  FilePageCount: number | null; CreatedBy: string | null; CreatedUtc: string; CanRestore: boolean;
  IsOriginal?: boolean; IsUpdated?: boolean; CanDelete?: boolean;
}

export interface FileNote {
  FileContentNotesID: number;
  FileContentID: number;
  FileNotes: string;
  CreateDate: string;
  CreatedBy?: string | null;
  CanDelete?: boolean;
}

export interface AddNotePayload {
  fileContentNotesID: number;
  fileContentID: number;
  fileNotes: string;
  createDate: string;
}


export interface SearchAnalyticsResponse {
  EnterpriseID: number;
  EnterpriseName: string;
  FromDate: string;
  ToDate: string;
  Days: number;
  TotalSearches: number;
  SuccessfulSearches: number;
  NoResultSearches: number;
  ActiveSearchUsers: number;
  SuccessRate: number;
  DailyTrend: Array<{ Date: string; Total: number; Successful: number }>;
  PopularTerms: Array<{ SearchTerm: string; SearchCount: number; SuccessfulCount: number }>;
  NoResultTerms: Array<{ SearchTerm: string; SearchCount: number }>;
  SearchTypes: Array<{ SearchType: string; SearchCount: number }>;
  DepartmentUsage: Array<{ DepartmentID: number | null; DepartmentName: string; SearchCount: number }>;
}


export interface DocumentInsightsResponse {
  IsSearchable: boolean;
  Status: string;
  Message: string;
  TotalPages: number;
  PagesWithText: number;
  PagesWithoutText: number;
  NonSearchablePages: number[];
  ExtractedCharacterCount: number;
  ExtractedText: string;
  ImportantInformation: Array<{ Label: string; Values: string[] }>;
  KeyPoints: string[];
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private http = inject(HttpClient);
  public globalSearchTrigger$ = new BehaviorSubject<GlobalSearchPayload | null>(null);

  private get baseUrl(): string {
    return (environment.apiBaseUrl || '').replace(/\/+$/, '');
  }

  // Do not cache department membership in the browser. Membership can be revoked
  // by an administrator while the user remains signed in.

  getAuditLogs(filters: { enterpriseId: number; fromDate: string; toDate: string; category: string; search: string; page: number; pageSize: number; sortBy?: string; sortDirection?: string }): Observable<{ totalRecords: number; page: number; pageSize: number; totalPages: number; items: AuditLogItem[] }> {
    return this.http.get<any>(`${this.baseUrl}/Audit/Logs`, { params: {
      enterpriseId: String(filters.enterpriseId), fromDate: filters.fromDate, toDate: filters.toDate,
      category: filters.category, search: filters.search, page: String(filters.page), pageSize: String(filters.pageSize),
      sortBy: filters.sortBy || 'occurredUtc', sortDirection: filters.sortDirection || 'desc'
    }});
  }

  recordDocumentPrint(documentId: number): Observable<any> {
    return this.http.post(`${this.baseUrl}/Audit/DocumentAction`, { documentId, action: 'Print' });
  }

  getDepartmentsByEnterpriseId(enterpriseId: number): Observable<Department[]> {
    return this.http.post<Department[]>(
      `${this.baseUrl}/GetDepartmentByEnterpriseId`,
      { enterpriseId, sortColumn: '', sortDirection: '' }
    );
  }

  getDepartments(): Observable<Department[]> {
    return this.http.get<Department[]>(`${this.baseUrl}/GetDepartmentDataList`);
  }


  recordDocumentSearch(payload: { fileID: number; searchTerm: string; searchType: 'PDF' | 'Excel'; resultCount: number }): Observable<any> {
    return this.http.post(`${this.baseUrl}/Admin/SearchAnalytics/Record`, payload);
  }

  getSearchAnalytics(enterpriseId: number, days: number): Observable<SearchAnalyticsResponse> {
    return this.http.get<SearchAnalyticsResponse>(
      `${this.baseUrl}/Admin/SearchAnalytics?enterpriseId=${enterpriseId}&days=${days}`
    );
  }

  searchFiles(payload: GlobalSearchPayload): Observable<FileResponse> {
    return this.http.post<FileResponse>(`${this.baseUrl}/FileContent/Search`, payload);
  }

  getFileContent(fileId: number): Observable<FileContentDataResponse> {
    // Prevent browser/proxy caches from returning metadata from an earlier upload.
    return this.http.get<FileContentDataResponse>(`${this.baseUrl}/FileContent/Get/${fileId}`, {
      headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' },
      params: { '_': Date.now().toString() }
    });
  }

  downloadFileContent(fileId: number): Observable<Blob> {
    // A fresh request is important when a document is replaced under the same file ID.
    return this.http.get(`${this.baseUrl}/FileContent/Download/${fileId}`, {
      responseType: 'blob',
      headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' },
      params: { '_': Date.now().toString() }
    });
  }

  replacePdfDocument(fileId: number, formData: FormData): Observable<any> {
    return this.http.post(`${this.baseUrl}/FileContent/ReplacePdf/${fileId}`, formData);
  }

  replaceExcelDocument(fileId: number, formData: FormData): Observable<any> {
    return this.http.post(`${this.baseUrl}/FileContent/ReplaceExcel/${fileId}`, formData);
  }

  extractDocumentInsights(fileId: number): Observable<DocumentInsightsResponse> {
    return this.http.post<DocumentInsightsResponse>(`${this.baseUrl}/FileContent/ExtractInsights/${fileId}`, {});
  }

  getDocumentVersionHistory(fileId: number): Observable<DocumentVersionHistoryItem[]> {
    return this.http.get<DocumentVersionHistoryItem[]>(`${this.baseUrl}/FileContent/VersionHistory/${fileId}`);
  }

  downloadDocumentVersion(fileId: number, versionNumber: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/FileContent/VersionHistory/Download/${fileId}/${versionNumber}`, {
      responseType: 'blob',
      headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' },
      params: { '_': Date.now().toString() }
    });
  }

  deleteDocumentVersion(fileId: number, versionNumber: number): Observable<any> {
    return this.http.delete(`${this.baseUrl}/FileContent/VersionHistory/${fileId}/${versionNumber}`);
  }

  restoreDocumentVersion(fileId: number, versionNumber: number): Observable<any> {
    return this.http.post(`${this.baseUrl}/FileContent/RestoreVersion/${fileId}/${versionNumber}`, {});
  }

  getNotes(fileId: number): Observable<FileNote[]> {
    return this.http.get<FileNote[]>(`${this.baseUrl}/FileContent/GetNotes/${fileId}`);
  }

  addNote(payload: AddNotePayload): Observable<any> {
    return this.http.post(`${this.baseUrl}/FileContent/AddNotes`, payload);
  }

  deleteNote(noteId: number): Observable<any> {
    return this.http.delete(`${this.baseUrl}/FileContent/DeleteNote/${noteId}`);
  }

  uploadFile(formData: FormData): Observable<HttpEvent<any>> {
    return this.http.post<any>(`${this.baseUrl}/FileContent/Upload`, formData, {
      reportProgress: true,
      observe: 'events'
    });
  }

  deleteFiles(fileContentIds: number[]): Observable<any> {
    return this.http.delete(`${this.baseUrl}/FileContent/Delete`, {
      body: { fileContentIds }
    });
  }

  moveFiles(fileContentIds: number[], targetDepartmentId: number): Observable<any> {
    return this.http.post(`${this.baseUrl}/FileContent/Move`, {
      fileContentIds,
      targetDepartmentId
    });
  }

  canMoveDocuments(enterpriseId: number): Observable<{ canMove: boolean }> {
    return this.http.get<{ canMove: boolean }>(`${this.baseUrl}/FileContent/CanMove/${enterpriseId}`);
  }
}

export interface AuditLogItem {
  id: number; occurredUtc: string; actorName: string; action: string; category: string;
  entityType?: string; entityName?: string; details?: string; departmentId?: number; documentId?: number;
}
