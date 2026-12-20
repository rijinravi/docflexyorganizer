import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

interface Tutorial {
  number: string;
  title: string;
  description: string;
  duration: string;
  topics: string[];
}

@Component({
  selector: 'app-help-support',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './help-support.component.html',
  styleUrl: './help-support.component.scss'
})
export class HelpSupportComponent {
  readonly supportEmail = 'info@rijintech.com';
  readonly currentYear = new Date().getFullYear();

  // Add each recording URL here when the tutorial videos are ready.
  // Until then, the cards intentionally display "Video coming soon".
  readonly tutorials: Tutorial[] = [
    {
      number: '01',
      title: 'Onboarding, Subscription & Enterprise Setup',
      description: 'A step-by-step introduction for a new DocFlexly customer.',
      duration: 'Getting started',
      topics: ['Create your account and verify your email', 'Choose a subscription and complete payment', 'Submit your enterprise details', 'Create and manage your departments']
    },
    {
      number: '02',
      title: 'Login, Departments & File Upload',
      description: 'Learn how to enter your workspace and organize its documents.',
      duration: 'Workspace basics',
      topics: ['Sign in and select your enterprise', 'Open and navigate departments', 'Understand department folders', 'Upload documents and files']
    },
    {
      number: '03',
      title: 'Search & Find Documents',
      description: 'Find the right document using DocFlexly search tools.',
      duration: 'Search',
      topics: ['Use global search', 'Choose departments and search filters', 'Review search results', 'Understand search insights']
    },
    {
      number: '04',
      title: 'View, Download, Print & Voice Search',
      description: 'Work with documents after finding them.',
      duration: 'Document tools',
      topics: ['Open and view documents', 'Use document and Excel viewers', 'Download and print files', 'Use voice search and text highlighting where supported']
    },
    {
      number: '05',
      title: 'Team & Department Management',
      description: 'Manage the people who can access your enterprise content.',
      duration: 'Team administration',
      topics: ['Add team members', 'Link users to departments', 'Unlink users when access changes', 'Manage department access and permissions']
    }
  ];

  readonly faqs = [
    { question: 'How do I get started with DocFlexly?', answer: 'Validate your email, choose a subscription plan, complete payment and submit your enterprise details. You will be notified when the enterprise request is reviewed.' },
    { question: 'How do I upload documents?', answer: 'Sign in, select your enterprise, open the relevant department folder and use Upload File. Your available storage depends on your subscription plan.' },
    { question: 'Why can’t I see a department or document?', answer: 'Check that you selected the correct enterprise and that your account has access to the department. Contact support if the issue continues.' },
    { question: 'How can I manage team access?', answer: 'Use Team Management to manage enterprise members and their department access, subject to your account permissions.' },
    { question: 'How do I get help with a payment or subscription?', answer: 'Email info@rijintech.com with your registered email address and a brief description of the issue. Do not send passwords or payment card details.' }
  ];
}
