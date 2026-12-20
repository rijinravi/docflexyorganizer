import { Component, OnInit, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { SubscriptionService, SubscriptionPlan } from '../../services/subscription.service';
import { environment } from '../../../environments/environment';

declare global { interface Window { Razorpay:any; } }
@Component({selector:'app-subscribe',standalone:true,imports:[CommonModule,ReactiveFormsModule,RouterLink],templateUrl:'./subscribe.component.html',styleUrl:'./subscribe.component.scss'})
export class SubscribeComponent implements OnInit {
  plans:SubscriptionPlan[]=[]; selectedPlan='GROWTH10'; readonly isDevelopmentMode = !environment.production; busy=false; message=''; error=''; emailChecked=false; otpSent=false; otp=''; showOtp=false; paidSubscriptionId:number|null=null; paymentComplete=false; recovering=false; recoveryComplete=false; recoveryStatus=''; private readonly recoveryKey='DocFlexly.pendingSubscriptionPayment';
  emailForm; enterpriseForm;
  showEnterprisePhone = false;
  constructor(private fb:FormBuilder,private service:SubscriptionService,private router:Router,private ngZone:NgZone){
    // A pending payment is valid only while the customer remains in the
    // subscription flow. Clear it when they navigate away (for example, back to login).
    this.router.events.subscribe(event=>{
      if(event instanceof NavigationStart && !event.url.split('?')[0].startsWith('/subscribe')){
        sessionStorage.removeItem(this.recoveryKey);
      }
    });
    this.emailForm=this.fb.nonNullable.group({email:['',[Validators.required,Validators.email]]});
    this.enterpriseForm=this.fb.nonNullable.group({enterpriseName:['',[Validators.required,Validators.maxLength(200)]],addressLine1:[''],city:[''],state:[''],zip:['',[Validators.pattern(/^[1-9][0-9]{5}$/)]],phone:['',[Validators.required,Validators.pattern(/^[6-9][0-9]{9}$/)]]});
    this.emailForm.controls.email.valueChanges.subscribe(()=>{this.emailChecked=false;this.otpSent=false;this.otp='';});
  }
  ngOnInit(){
    this.service.getPlans().subscribe({next:p=>this.plans=p,error:()=>this.error='Unable to load subscription plans.'});

    // Restore only a real, verifiable payment callback or an explicitly recovered
    // paid subscription. An unfinished order alone must never open the enterprise form.
    const raw=sessionStorage.getItem(this.recoveryKey);
    if(!raw)return;

    try{
      const saved=JSON.parse(raw);

      if(saved?.flow==='recovery' && saved?.email && saved?.subscriptionId){
        this.emailForm.controls.email.setValue(saved.email,{emitEvent:false});
        this.busy=true;
        this.service.resumePaidSubscription(saved.email).subscribe({
          next:r=>{
            this.busy=false;
            if(r.requestSubmitted){
              this.ngZone.run(()=>{
                sessionStorage.removeItem(this.recoveryKey);
                this.showRecoveryStatus(r.status, r.requestStatus, r.message);
              });
              return;
            }
            if(r.subscriptionId){
              this.showEnterpriseForm(r.subscriptionId);
            }else{
              sessionStorage.removeItem(this.recoveryKey);
            }
          },
          error:()=>{
            this.busy=false;
            sessionStorage.removeItem(this.recoveryKey);
            this.error='We could not restore the paid subscription. Please use “Already paid? Recover payment” and verify your email.';
          }
        });
        return;
      }

      if(saved?.payload?.subscriptionId && saved?.payload?.paymentId && saved?.payload?.signature && saved?.email){
        this.emailForm.controls.email.setValue(saved.email,{emitEvent:false});
        this.busy=true;
        this.service.verifyPayment(saved.payload).subscribe({
          next:()=>{this.busy=false;this.showEnterpriseForm(saved.payload.subscriptionId);},
          error:()=>{
            this.busy=false;
            sessionStorage.removeItem(this.recoveryKey);
            this.error='We could not resume payment verification automatically. Use “Recover paid subscription” and verify your email.';
          }
        });
      }else{
        // Remove abandoned order-only or malformed state.
        sessionStorage.removeItem(this.recoveryKey);
      }
    }catch{
      sessionStorage.removeItem(this.recoveryKey);
    }
  }
  onEnterpriseZipInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const cleanedValue = input.value.replace(/[^0-9]/g, '').slice(0, 6);
    input.value = cleanedValue;
    this.enterpriseForm.controls.zip.setValue(cleanedValue);
  }
  onEnterprisePhoneInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const cleanedValue = input.value.replace(/[^0-9]/g, '').slice(0, 10);
    input.value = cleanedValue;
    this.enterpriseForm.controls.phone.setValue(cleanedValue);
  }
  clearPendingPaymentState(){sessionStorage.removeItem(this.recoveryKey);}
  private showRecoveryStatus(status?:string, requestStatus?:string, apiMessage?:string){
    const normalized=([status,requestStatus].filter(Boolean).some(x=>['active','approved'].includes(String(x).toLowerCase())) ? 'active' : String(requestStatus||status||'EnterprisePending').toLowerCase());
    this.paymentComplete=false;
    this.paidSubscriptionId=null;
    this.recoveryComplete=true;
    this.recoveryStatus=normalized;
    this.error='';
    if(normalized==='active' || normalized==='approved'){
      this.message='Your enterprise account is active. You can sign in to DocFlexly.';
    }else{
      this.message=apiMessage || 'Your enterprise request has been submitted and is awaiting approval. We will notify you when it is reviewed.';
    }
  }
  private showEnterpriseForm(subscriptionId:number){
    // Razorpay invokes its handler outside Angular's zone. Re-enter Angular so
    // the template switches from the plan picker to the enterprise form immediately.
    this.ngZone.run(()=>{
      this.paymentComplete=true;
      this.paidSubscriptionId=subscriptionId;
      this.busy=false;
      this.error='';
      this.message='Payment verified. Submit your enterprise creation request.';
    });
  }
  recoverPaidSubscription(){
    const email=this.emailForm.controls.email.value.trim();
    if(this.emailForm.controls.email.invalid){this.emailForm.controls.email.markAsTouched();return;}
    this.busy=true;this.error='';this.recovering=true;this.otpSent=false;this.otp='';
    this.service.sendEmailOtp(email).subscribe({next:r=>{this.busy=false;this.otpSent=true;this.message=r.message||'A recovery verification code has been sent to your email.';},error:e=>{this.busy=false;this.error=e.error?.message||'Unable to send recovery code.';}});
  }
  private finishPaidRecovery(){
    const email=this.emailForm.controls.email.value.trim();
    this.busy=true;
    this.service.resumePaidSubscription(email).subscribe({next:r=>{this.busy=false;this.recovering=false;if(r.requestSubmitted){this.ngZone.run(()=>{sessionStorage.removeItem(this.recoveryKey);this.showRecoveryStatus(r.status, r.requestStatus, r.message);});}else{sessionStorage.setItem(this.recoveryKey,JSON.stringify({flow:'recovery',email,subscriptionId:r.subscriptionId}));this.showEnterpriseForm(r.subscriptionId);}},error:e=>{this.busy=false;this.error=e.error?.message||'Unable to recover the paid subscription.';}});
  }
  get selected(){return this.plans.find(x=>x.code===this.selectedPlan);}
  formatStorage(plan:SubscriptionPlan):string{return plan.storageMb ? `${plan.storageMb} MB` : `${plan.storageGb} GB`;}
  get total(){return this.selected ? this.selected.amountPaise/100 : 0;}
  checkEmail(){if(this.emailForm.invalid){this.emailForm.markAllAsTouched();return;}this.busy=true;this.error='';this.service.checkEmail(this.emailForm.controls.email.value.trim()).subscribe({next:r=>{if(!r.available){this.busy=false;this.error=r.message;return;}this.service.sendEmailOtp(this.emailForm.controls.email.value.trim()).subscribe({next:otp=>{this.busy=false;this.otpSent=true;this.message=otp.message||'Verification code sent.';},error:e=>{this.busy=false;this.error=e.error?.message||'Unable to send verification code.';}});},error:e=>{this.busy=false;this.error=e.error?.message||'Unable to validate email.';}});}
  resendOtp(){if(!this.otpSent||this.busy)return;this.busy=true;this.error='';this.service.sendEmailOtp(this.emailForm.controls.email.value.trim()).subscribe({next:r=>{this.busy=false;this.message=r.message||'A new verification code has been sent.';this.otp='';},error:e=>{this.busy=false;this.error=e.error?.message||'Unable to resend verification code. Please check the API email configuration and server logs.';}});}
  verifyOtp(){if(!this.otp.trim())return;this.busy=true;this.service.verifyEmailOtp(this.emailForm.controls.email.value.trim(),this.otp.trim()).subscribe({next:r=>{this.busy=false;this.emailChecked=true;this.message=r.message;if(this.recovering)this.finishPaidRecovery();},error:e=>{this.busy=false;this.error=e.error?.message||'Invalid verification code.';}});}
  async pay(){if(!this.emailChecked||!this.selected)return;this.busy=true;this.error='';
    this.service.createOrder(this.emailForm.controls.email.value.trim(),this.selectedPlan).subscribe({next:order=>{this.busy=false;this.openCheckout(order);},error:e=>{this.busy=false;this.error=e.error?.message||'Unable to start payment.';}});
  }
  private openCheckout(order:any){
    // Keep the order reference so a captured payment can be recovered after refresh.
    sessionStorage.setItem(this.recoveryKey,JSON.stringify({email:this.emailForm.controls.email.value.trim(),subscriptionId:order.subscriptionId,orderId:order.orderId}));
    const launch=()=>{const options={key:order.keyId,amount:order.amount,currency:order.currency,name:'DocFlexly',description:`${this.selected ? this.formatStorage(this.selected) : 'Subscription'} monthly plan`,order_id:order.orderId,prefill:{email:this.emailForm.controls.email.value},theme:{color:'#00878a'},handler:(response:any)=>{const payload={subscriptionId:order.subscriptionId,paymentId:response.razorpay_payment_id,signature:response.razorpay_signature};sessionStorage.setItem(this.recoveryKey,JSON.stringify({email:this.emailForm.controls.email.value.trim(),payload}));this.busy=true;this.service.verifyPayment(payload).subscribe({next:()=>{this.busy=false;this.showEnterpriseForm(order.subscriptionId);},error:e=>{this.busy=false;this.error=e.error?.message||'Payment verification is pending. Do not pay again; refresh this page or recover the payment.';}});},modal:{ondismiss:()=>{this.message='Payment window closed. You can retry checkout.';}}};new window.Razorpay(options).open();};
    if(window.Razorpay){launch();return;}const script=document.createElement('script');script.src='https://checkout.razorpay.com/v1/checkout.js';script.onload=launch;script.onerror=()=>this.error='Unable to load Razorpay Checkout.';document.body.appendChild(script);
  }
  submitEnterprise(){if(this.enterpriseForm.invalid||!this.paidSubscriptionId){this.enterpriseForm.markAllAsTouched();return;}this.busy=true;this.service.requestEnterprise({...this.enterpriseForm.value,subscriptionId:this.paidSubscriptionId}).subscribe({next:r=>{this.busy=false;this.paymentComplete=false;this.paidSubscriptionId=null;this.recoveryComplete=true;this.recoveryStatus='enterprisepending';this.message=r.message||'Your enterprise request has been submitted and is awaiting approval. We will notify you when it is reviewed.';sessionStorage.removeItem(this.recoveryKey);},error:e=>{this.busy=false;this.error=e.error?.message||'Unable to submit enterprise request.';}});}
}
