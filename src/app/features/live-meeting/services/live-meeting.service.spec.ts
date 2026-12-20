import { TestBed } from '@angular/core/testing';

import { LiveMeetingService } from './live-meeting.service';

describe('LiveMeetingService', () => {
  let service: LiveMeetingService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(LiveMeetingService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
