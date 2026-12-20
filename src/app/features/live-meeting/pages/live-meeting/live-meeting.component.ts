import {
  Component,
  ElementRef,
  OnInit,
  ViewChild
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';

import {
  Meeting,
  LiveMeetingService
} from '../../services/live-meeting.service';

@Component({
  selector: 'app-live-meeting',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './live-meeting.component.html',
  styleUrls: ['./live-meeting.component.scss']
})
export class LiveMeetingComponent implements OnInit {

  // List of all meetings
  meetings: Meeting[] = [];

  // Currently selected meeting
  selectedMeeting: Meeting | null = null;

  // Video element
  @ViewChild('videoPlayer')
  videoPlayer!: ElementRef<HTMLVideoElement>;

  loading = true;
  error = false;
   enterpriseName: string = '';

  constructor(
    private liveMeetingService: LiveMeetingService,
    private router: Router
  ) {}

  ngOnInit(): void {

    this.loadMeeting();

  }

  loadMeeting(): void {

    this.loading = true;
    this.error = false;

     
  const enterpriseId = localStorage.getItem('SelectedEnterpriseId');

    this.enterpriseName =localStorage.getItem('SelectedEnterpriseName') || '';
      


    this.liveMeetingService.getMeeting(Number(enterpriseId))
      .subscribe({

        next: (result: Meeting[]) => {

          // Store all meetings
          this.meetings = result || [];

          // Automatically select the first meeting
          if (this.meetings.length > 0) {

            this.selectedMeeting = this.meetings[0];

          } else {

            this.selectedMeeting = null;

          }

          this.loading = false;

        },

        error: (err) => {

          console.error(
            'Unable to load  meetings',
            err
          );

          this.loading = false;
          this.error = true;

        }

      });
  }

  /**
   * Select a meeting from the list
   */
  selectMeeting(meeting: Meeting): void {

    this.selectedMeeting = meeting;

    // Reload the video with the newly selected URL
    setTimeout(() => {

      if (this.videoPlayer) {

        const video = this.videoPlayer.nativeElement;

        video.load();

      }

    });

  }

  /**
   * Go back to dashboard
   */
  goBack(): void {

    this.router.navigate(['/dashboard']);

  }

}