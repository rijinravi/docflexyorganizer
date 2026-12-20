import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, forkJoin, map } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface AdminEnterprise {
  EnterPriseID: number;
  EnterpriseName: string;
  EnterpriseKey?: string;
  PrimaryAddressLine1?: string;
  PrimaryCity?: string;
  PrimaryState?: string;
  PrimaryZip?: string;
  EmailAddress?: string;
  IsActive?: number | boolean;
  TotalStorageBytes?: number;
  TotalStorageMB?: number;
  DocumentCount?: number;
}

export interface AdminDepartment {
  DepartmenId: number;
  EnterpriseId: number;
  DepartmentName: string;
  DepartmentColor?: string;
  Isactive?: boolean;
  TotalStorageBytes?: number;
  TotalStorageMB?: number;
  DocumentCount?: number;
}

export interface AdminUser {
  LoginAccountID: number;
  Username: string;
  EmailAddress?: string;
  MobileNumber?: string;
  IsSpecialUser?: boolean;
  IsActive?: boolean;
  IsLinked: boolean;
}

@Injectable({ providedIn: 'root' })
export class AdminService {
  private http = inject(HttpClient);

  private get baseUrl(): string {
    return (environment.apiBaseUrl || '').replace(/\/+$/, '');
  }

  getEnterprises(): Observable<AdminEnterprise[]> {
    return this.http.get<any[]>(`${this.baseUrl}/Admin/Enterprises`).pipe(
      map(rows => (rows || []).map(x => ({
        EnterPriseID: x.EnterPriseID ?? x.enterPriseID,
        EnterpriseName: x.EnterpriseName ?? x.enterpriseName,
        EnterpriseKey: x.EnterpriseKey ?? x.enterpriseKey,
        PrimaryAddressLine1: x.PrimaryAddressLine1 ?? x.primaryAddressLine1,
        PrimaryCity: x.PrimaryCity ?? x.primaryCity,
        PrimaryState: x.PrimaryState ?? x.primaryState,
        PrimaryZip: x.PrimaryZip ?? x.primaryZip,
        EmailAddress: x.EmailAddress ?? x.emailAddress,
        IsActive: x.IsActive ?? x.isActive,
        TotalStorageBytes: x.TotalStorageBytes ?? x.totalStorageBytes ?? 0,
        TotalStorageMB: x.TotalStorageMB ?? x.totalStorageMB ?? 0,
        DocumentCount: x.DocumentCount ?? x.documentCount ?? 0
      })))
    );
  }

  createEnterprise(body: Partial<AdminEnterprise>): Observable<any> {
    return this.http.post(`${this.baseUrl}/Admin/Enterprises`, body);
  }

  // Backend: [HttpGet("Departments")] with [FromQuery] long? enterpriseId.
  // Resulting URL: /Admin/Departments?enterpriseId={id}
  getDepartments(enterpriseId: number): Observable<AdminDepartment[]> {
    const params = new HttpParams().set('enterpriseId', String(enterpriseId));

    return this.http.get<any[]>(`${this.baseUrl}/Admin/Departments`, { params }).pipe(
      map(rows => (rows || []).map(x => ({
        DepartmenId: x.DepartmenId ?? x.departmenId,
        EnterpriseId: x.EnterpriseId ?? x.enterpriseId,
        DepartmentName: x.DepartmentName ?? x.departmentName,
        DepartmentColor: x.DepartmentColor ?? x.departmentColor,
        Isactive: x.Isactive ?? x.isactive,
        TotalStorageBytes: x.TotalStorageBytes ?? x.totalStorageBytes ?? 0,
        TotalStorageMB: x.TotalStorageMB ?? x.totalStorageMB ?? 0,
        DocumentCount: x.DocumentCount ?? x.documentCount ?? 0
      })))
    );
  }

  // Backend: [HttpPost("Departments")], EnterpriseId is in the body.
  createDepartment(
    enterpriseId: number,
    departmentName: string,
    departmentColor: string
  ): Observable<any> {
    return this.http.post(`${this.baseUrl}/Admin/Departments`, {
      EnterpriseId: enterpriseId,
      DepartmentName: departmentName,
      DepartmentColor: departmentColor
    });
  }

  getUsers(): Observable<AdminUser[]> {
    return this.http.get<any[]>(`${this.baseUrl}/Admin/Users`).pipe(
      map(rows => (rows || []).map(x => ({
        LoginAccountID: x.LoginAccountID ?? x.loginAccountID,
        Username: x.Username ?? x.username,
        EmailAddress: x.EmailAddress ?? x.emailAddress,
        MobileNumber: x.MobileNumber ?? x.mobileNumber,
        IsSpecialUser: x.IsSpecialUser ?? x.isSpecialUser,
        IsActive: x.IsActive ?? x.isActive,
        IsLinked: false
      })))
    );
  }

  getEnterpriseUsers(enterpriseId: number): Observable<AdminUser[]> {
    return this.http.get<any[]>(`${this.baseUrl}/Admin/EnterpriseUsers/${enterpriseId}`).pipe(
      map(rows => (rows || []).map(x => ({
        LoginAccountID: x.LoginAccountID ?? x.loginAccountID,
        Username: x.Username ?? x.username,
        EmailAddress: x.EmailAddress ?? x.emailAddress,
        MobileNumber: x.MobileNumber ?? x.mobileNumber,
        IsSpecialUser: x.IsSpecialUser ?? x.isSpecialUser,
        IsActive: x.IsActive ?? x.isActive,
        IsLinked: this.asBoolean(x.AssignmentIsActive ?? x.assignmentIsActive ?? x.IsLinked ?? x.isLinked)
      })))
    );
  }

  /**
   * Returns every active login account with its assignment status for this enterprise.
   * /Admin/Users returns the user directory; /Admin/EnterpriseUsers/{id} returns
   * assignment history. Combining them lets the administrator link existing users.
   */
  getEnterpriseUserCandidates(enterpriseId: number): Observable<AdminUser[]> {
    return forkJoin({
      users: this.getUsers(),
      assignments: this.getEnterpriseUsers(enterpriseId)
    }).pipe(
      map(({ users, assignments }) => {
        const linkedIds = new Set(
          assignments.filter(x => x.IsLinked).map(x => Number(x.LoginAccountID))
        );
        return users.map(user => ({
          ...user,
          IsLinked: linkedIds.has(Number(user.LoginAccountID))
        }));
      })
    );
  }

  /** Creates a password-hashed account and links it to the enterprise on the API. */
  createAndLinkEnterpriseUser(body: {
    EnterpriseID: number;
    Username: string;
    Password: string;
    ConfirmPassword: string;
    EmailAddress: string;
    MobileNumber: string;
    IsSpecialUser: boolean;
  }): Observable<any> {
    return this.http.post(`${this.baseUrl}/Admin/Users/CreateAndLink`, body);
  }

  setEnterpriseUser(enterpriseId: number, userId: number, linked: boolean): Observable<any> {
    if (linked) {
      return this.http.post(`${this.baseUrl}/Admin/EnterpriseUsers`, {
        LoginAccountID: userId,
        EnterpriseID: enterpriseId
      });
    }

    return this.http.delete(`${this.baseUrl}/Admin/EnterpriseUsers/${enterpriseId}/${userId}`);
  }

  /**
   * Shows users linked to the selected enterprise and overlays their status for
   * this department. Department access is a separate assignment from enterprise
   * access; using the global user directory here can omit eligible enterprise users.
   */
  getDepartmentUsers(departmentId: number, enterpriseId: number): Observable<AdminUser[]> {
    return forkJoin({
      enterpriseCandidates: this.getEnterpriseUserCandidates(enterpriseId),
      departmentAssignments: this.http.get<any[]>(`${this.baseUrl}/Admin/DepartmentUsers/${departmentId}`)
    }).pipe(
      map(({ enterpriseCandidates, departmentAssignments }) => {
        const departmentLinkedIds = new Set(
          (departmentAssignments || [])
            .filter(x => this.asBoolean(x.AssignmentIsActive ?? x.assignmentIsActive ?? x.IsLinked ?? x.isLinked))
            .map(x => Number(x.LoginAccountID ?? x.loginAccountID))
        );

        // A user must be linked to this enterprise before department access can be granted.
        return enterpriseCandidates
          .filter(user => user.IsLinked)
          .map(user => ({ ...user, IsLinked: departmentLinkedIds.has(Number(user.LoginAccountID)) }));
      })
    );
  }

  private asBoolean(value: any): boolean {
    return value === true || value === 1 || value === '1' ||
      (typeof value === 'string' && value.toLowerCase() === 'true');
  }

  setDepartmentUser(departmentId: number, userId: number, linked: boolean): Observable<any> {
    if (linked) {
      return this.http.post(`${this.baseUrl}/Admin/DepartmentUsers`, {
        LoginAccountID: userId,
        DepartmentID: departmentId
      });
    }

    return this.http.delete(`${this.baseUrl}/Admin/DepartmentUsers/${departmentId}/${userId}`);
  }
}
