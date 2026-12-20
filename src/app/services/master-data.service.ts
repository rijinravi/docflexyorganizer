import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map, shareReplay } from 'rxjs/operators';
import { ApiService } from './api.service';

export interface MasterOption {
  label: string;
  value: string;
  key?: number;
}

@Injectable({ providedIn: 'root' })
export class MasterDataService {
  private api = inject(ApiService);

  readonly titleOptions: MasterOption[] = [
    { label: '', value: '' },
    { label: 'Mr.', value: 'Mr' },
    { label: 'Mrs.', value: 'Mrs' },
    { label: 'Ms.', value: 'Ms' },
    { label: 'Dr.', value: 'Dr' },
  ];

  readonly billingAddressOptions: MasterOption[] = [
    { label: 'Primary', value: 'Primary' },
    { label: 'Alternative', value: 'Alternative' },
  ];

  readonly maritalStatusOptions: MasterOption[] = [
    { label: 'Single', value: 'Single' },
    { label: 'Married', value: 'Married' },
    { label: 'Divorced', value: 'Divorced' },
    { label: 'Widowed', value: 'Widowed' },
  ];

  readonly sexOptions: MasterOption[] = [
    { label: 'Male', value: 'Male' },
    { label: 'Female', value: 'Female' },
    { label: 'Unknown', value: 'Unknown' },
  ];

  readonly contactMethodOptions: MasterOption[] = [
    { label: '', value: '' },
    { label: 'Home', value: 'Home' },
    { label: 'Work', value: 'Work' },
    { label: 'Mobile', value: 'Mobile' },
    { label: 'Email', value: 'Email' },
  ];

  readonly financialLocationOptions: MasterOption[] = [
    { label: 'All', value: 'All' },
    { label: 'Therapy Location', value: 'Therapy Location' },
    { label: 'GETWELL MEDICAL', value: 'GETWELL MEDICAL' },
  ];

  readonly scheduleIIRxOptions: MasterOption[] = [
    { label: '', value: '' },
    { label: 'Yes', value: 'Yes' },
    { label: 'No', value: 'No' },
  ];

  private raceList$?: Observable<MasterOption[]>;
  private ethnicityList$?: Observable<MasterOption[]>;
  private statusList$?: Observable<MasterOption[]>;
  private categoryList$?: Observable<MasterOption[]>;
  private billingList$?: Observable<MasterOption[]>;
  private languageList$?: Observable<MasterOption[]>;

  getRaceList(): Observable<MasterOption[]> {
    return this.raceList$ ??= this.api.postShared<{ raceKey: number; raceName: string }[]>('Shared/RaceList')
      .pipe(
        map(items => items.map(i => ({ label: i.raceName, value: i.raceName, key: i.raceKey }))),
        shareReplay(1)
      );
  }

  getEthnicityList(): Observable<MasterOption[]> {
    return this.ethnicityList$ ??= this.api.postShared<{ ethnicityKey: number; ethnicityName: string }[]>('Shared/EthnicityList')
      .pipe(
        map(items => items.map(i => ({ label: i.ethnicityName, value: i.ethnicityName, key: i.ethnicityKey }))),
        shareReplay(1)
      );
  }

  getPatientStatuses(): Observable<MasterOption[]> {
    return this.statusList$ ??= this.api.postShared<{ statusKey: number; statusName: string }[]>('Shared/PatientStatus')
      .pipe(
        map(items => items.map(i => ({ label: i.statusName, value: i.statusName, key: i.statusKey }))),
        shareReplay(1)
      );
  }

  getPatientCategories(): Observable<MasterOption[]> {
    return this.categoryList$ ??= this.api.postShared<{ categoryKey: number; categoryName: string }[]>('Shared/PatientCategories')
      .pipe(
        map(items => items.map(i => ({ label: i.categoryName, value: i.categoryName, key: i.categoryKey }))),
        shareReplay(1)
      );
  }

  getPatientBillings(): Observable<MasterOption[]> {
    return this.billingList$ ??= this.api.postShared<{ billingKey: number; billingName: string }[]>('Shared/PatientBilling')
      .pipe(
        map(items => items.map(i => ({ label: i.billingName, value: i.billingName, key: i.billingKey }))),
        shareReplay(1)
      );
  }

  getPreferredLanguageList(): Observable<MasterOption[]> {
    return this.languageList$ ??= this.api.postShared<{ languageKey: number; languageName: string }[]>('Shared/PreferredLanguageList')
      .pipe(
        map(items => items.map(i => ({ label: i.languageName, value: i.languageName, key: i.languageKey }))),
        shareReplay(1)
      );
  }
}
