import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface SubscriptionPlan { code:string; name:string; storageGb:number; storageMb?:number; amountPaise:number; currency:string; }
@Injectable({providedIn:'root'})
export class SubscriptionService {
  private http=inject(HttpClient);
  private get baseUrl(){return (environment.apiBaseUrl||'').replace(/\/+$/,'')+'/api/subscriptions';}
  getPlans():Observable<SubscriptionPlan[]>{return this.http.get<SubscriptionPlan[]>(`${this.baseUrl}/plans`);}
  checkEmail(email:string):Observable<any>{return this.http.post(`${this.baseUrl}/check-email`,{email});}
  sendEmailOtp(email:string):Observable<any>{return this.http.post(`${this.baseUrl}/send-email-otp`,{email});}
  verifyEmailOtp(email:string,code:string):Observable<any>{return this.http.post(`${this.baseUrl}/verify-email-otp`,{email,code});}
  getTeam(enterpriseId:number):Observable<any>{return this.http.get(`${this.baseUrl}/team`,{params:{enterpriseId:String(enterpriseId)}});}
  viewAsTeamMember(memberId:number,enterpriseId:number):Observable<any>{return this.http.post(`${this.baseUrl}/team/${memberId}/view-as`,{}, {params:{enterpriseId:String(enterpriseId)}});}
  inviteTeamMember(payload:any):Observable<any>{return this.http.post(`${this.baseUrl}/team/invite`,payload);}
  updateTeamMemberDepartments(memberId:number,payload:any):Observable<any>{return this.http.put(`${this.baseUrl}/team/${memberId}/departments`,payload);}
  removeTeamMember(memberId:number,enterpriseId:number):Observable<any>{return this.http.delete(`${this.baseUrl}/team/${memberId}`,{params:{enterpriseId:String(enterpriseId)}});}
  resendTeamActivation(memberId:number,enterpriseId:number):Observable<any>{return this.http.post(`${this.baseUrl}/team/${memberId}/resend-activation`,{}, {params:{enterpriseId:String(enterpriseId)}});}
  getMySubscription(enterpriseId:number):Observable<any>{return this.http.get(`${this.baseUrl}/my-subscription`,{params:{enterpriseId:String(enterpriseId)}});}
  createRenewalOrder(planCode:string,enterpriseId:number):Observable<any>{return this.http.post(`${this.baseUrl}/create-renewal-order`,{planCode,enterpriseId});}
  verifyRenewalPayment(payload:any):Observable<any>{return this.http.post(`${this.baseUrl}/verify-renewal-payment`,payload);}
  cancelScheduledDowngrade(enterpriseId:number):Observable<any>{return this.http.post(`${this.baseUrl}/cancel-scheduled-downgrade`,{enterpriseId});}
  getMyEnterprises():Observable<any[]>{return this.http.get<any[]>(`${this.baseUrl}/my-enterprises`);}
  getMyDepartments():Observable<any[]>{return this.http.get<any[]>(`${this.baseUrl}/my-departments`);}
  createOrder(email:string,planCode:string):Observable<any>{return this.http.post(`${this.baseUrl}/create-order`,{email,planCode});}
  verifyPayment(payload:any):Observable<any>{return this.http.post(`${this.baseUrl}/verify-payment`,payload);}
  resumePaidSubscription(email:string):Observable<any>{return this.http.post(`${this.baseUrl}/resume-paid-subscription`,{email});}
  requestEnterprise(payload:any):Observable<any>{return this.http.post(`${this.baseUrl}/enterprise-request`,payload);}
  requestDepartment(payload:any):Observable<any>{return this.http.post(`${this.baseUrl}/department-request`,payload);}
  activateAccount(token:string,password:string):Observable<any>{return this.http.post(`${this.baseUrl}/activate-account`,{token,password});}
  getMyRequests():Observable<any>{return this.http.get(`${this.baseUrl}/my-requests`);}
  getEnterpriseRequests():Observable<any[]>{return this.http.get<any[]>(`${this.baseUrl}/admin/enterprise-requests`);}
  getAllEnterpriseSubscriptions():Observable<any>{return this.http.get<any>(`${this.baseUrl}/admin/enterprise-subscriptions`);}
  approveEnterprise(id:number):Observable<any>{return this.http.post(`${this.baseUrl}/admin/enterprise-requests/${id}/approve`,{});}
  resendActivation(id:number):Observable<any>{return this.http.post(`${this.baseUrl}/admin/enterprise-requests/${id}/resend-activation`,{});}
  rejectEnterprise(id:number,notes:string):Observable<any>{return this.http.post(`${this.baseUrl}/admin/enterprise-requests/${id}/reject`,{notes});}
  getDepartmentRequests():Observable<any[]>{return this.http.get<any[]>(`${this.baseUrl}/admin/department-requests`);}
  approveDepartment(id:number):Observable<any>{return this.http.post(`${this.baseUrl}/admin/department-requests/${id}/approve`,{});}
  rejectDepartment(id:number,notes:string):Observable<any>{return this.http.post(`${this.baseUrl}/admin/department-requests/${id}/reject`,{notes});}
}
