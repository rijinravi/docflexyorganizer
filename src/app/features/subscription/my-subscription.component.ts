import { Component, NgZone, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SubscriptionService, SubscriptionPlan } from '../../services/subscription.service';
import { AuthService } from '../../services/auth.service';

declare global { interface Window { Razorpay: any; } }

@Component({
  selector: 'app-my-subscription',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './my-subscription.component.html',
  styleUrl: './my-subscription.component.scss'
})
export class MySubscriptionComponent implements OnInit {
  subscription: any = null;
  plans: SubscriptionPlan[] = [];
  selectedPlan = '';
  loading = true;
  paying = false;
  error = '';
  message = '';
  enterpriseId = 0;

  constructor(
    private service: SubscriptionService,
    private zone: NgZone,
    private auth: AuthService
  ) {
    // Use the enterprise selected by the signed-in user. The selection is
    // persisted in localStorage and mirrored in CurrentUser by AuthService.
    const user = this.auth.getCurrentUser();
    const storedId = localStorage.getItem('SelectedEnterpriseId');
    this.enterpriseId = Number(storedId || user?.selectedEnterpriseId || 0);
  }

  ngOnInit(): void {
    this.load();
    this.service.getPlans().subscribe({ next: p => this.plans = p, error: () => this.error = 'Unable to load plans.' });
  }

  load(): void {
    this.loading = true;
    if (this.enterpriseId <= 0) { this.loading = false; this.error = 'Select an enterprise before opening subscription details.'; return; }
    this.service.getMySubscription(this.enterpriseId).subscribe({
      next: s => {
        // API currently serializes payment DTO properties in PascalCase
        // (AmountPaise, Status, CreatedUtc, Id). Normalize them here so the
        // template can consistently use camelCase regardless of serializer settings.
        const rawPayments = Array.isArray(s?.payments) ? s.payments : [];
        this.subscription = {
          ...s,
          payments: rawPayments.map((p: any) => ({
            id: p.id ?? p.Id,
            amountPaise: p.amountPaise ?? p.AmountPaise ?? 0,
            status: p.status ?? p.Status ?? 'Unknown',
            createdUtc: p.createdUtc ?? p.CreatedUtc ?? p.verifiedUtc ?? p.VerifiedUtc ?? null,
            paymentId: p.paymentId ?? p.PaymentId ?? p.razorpayPaymentId ?? p.RazorpayPaymentId ?? null
          }))
        };
        this.selectedPlan = s.planCode;
        this.loading = false;
      },
      error: e => { this.loading = false; this.error = e.error?.message || 'Unable to load your subscription.'; }
    });
  }

  get selected(): SubscriptionPlan | undefined { return this.plans.find(p => p.code === this.selectedPlan); }
  get expiryLabel(): string { return this.subscription?.periodEndUtc ? new Date(this.subscription.periodEndUtc).toLocaleDateString() : 'Not available'; }
  get statusLabel(): string { return String(this.subscription?.status || '').replace(/([A-Z])/g, ' $1'); }

  get isDowngradeSelected(): boolean {
    return !!this.subscription && !!this.selected &&
      this.selected.storageGb < Number(this.subscription.storageGb || 0);
  }

  renew(): void {
    if (!this.selected || this.paying) return;
    this.paying = true; this.error = ''; this.message = '';
    this.service.createRenewalOrder(this.selectedPlan, this.enterpriseId).subscribe({
      next: order => {
        if (order?.scheduled) {
          this.paying = false;
          this.message = order.message || 'Downgrade scheduled successfully.';
          this.load();
          return;
        }
        this.openCheckout(order);
      },
      error: e => { this.paying = false; this.error = e.error?.message || 'Unable to create renewal payment.'; }
    });
  }

  cancelDowngrade(): void {
    if (this.paying || !this.subscription?.pendingPlanCode) return;
    this.paying = true; this.error = ''; this.message = '';
    this.service.cancelScheduledDowngrade(this.enterpriseId).subscribe({
      next: r => { this.paying = false; this.message = r.message || 'Scheduled downgrade cancelled.'; this.load(); },
      error: e => { this.paying = false; this.error = e.error?.message || 'Unable to cancel scheduled downgrade.'; }
    });
  }

  private openCheckout(order: any): void {
    const launch = () => {
      const options: any = {
        key: order.keyId, amount: order.amount, currency: order.currency || 'INR',
        name: 'DocFlexly', description: 'Subscription renewal - ' + this.selected?.name,
        order_id: order.orderId,
        prefill: { email: this.subscription?.email },
        theme: { color: '#00878a' },
        handler: (response: any) => {
          this.zone.run(() => {
            this.service.verifyRenewalPayment({
              renewalOrderId: order.renewalOrderId,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature
            }).subscribe({
              next: r => { this.paying = false; this.message = r.message || 'Subscription renewed successfully.'; this.load(); },
              error: e => { this.paying = false; this.error = e.error?.message || 'Payment verification is pending. Do not pay again; refresh and check your subscription.'; }
            });
          });
        },
        modal: { ondismiss: () => this.zone.run(() => { this.paying = false; this.message = 'Checkout closed. Your subscription has not been changed.'; }) }
      };
      new window.Razorpay(options).open();
    };
    if (window.Razorpay) { launch(); return; }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = launch;
    script.onerror = () => { this.paying = false; this.error = 'Unable to load Razorpay Checkout.'; };
    document.body.appendChild(script);
  }
}
