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
      title: 'Getting Started, Subscription & Enterprise Setup',
      description: 'Set up your DocFlexly account and prepare your enterprise workspace.',
      duration: 'Getting started',
      topics: [
        'Create your account, verify your email and sign in',
        'Choose a subscription plan and complete payment',
        'Submit enterprise details and follow approval status',
        'Understand subscription status, storage and available seats'
      ]
    },
    {
      number: '02',
      title: 'Departments, Uploads & Document Scanning',
      description: 'Organize files by department and add documents from your computer or a mobile device.',
      duration: 'Workspace basics',
      topics: [
        'Select your enterprise and open a department',
        'Upload existing documents into the correct department',
        'Use the mobile-friendly scanner to capture document pages',
        'Review, reorder or remove scanned pages and create a PDF before uploading'
      ]
    },
    {
      number: '03',
      title: 'Global Search, Filters & Voice Assistant',
      description: 'Find documents across your workspace and narrow results to the right department or content.',
      duration: 'Search',
      topics: [
        'Search across accessible enterprise documents',
        'Filter results and narrow a search by department',
        'Open search results and review document details',
        'Use the voice assistant for hands-free search and review matching results'
      ]
    },
    {
      number: '04',
      title: 'PDF & Excel Viewers, Editing and File Actions',
      description: 'Work with supported document formats directly in DocFlexly.',
      duration: 'Document tools',
      topics: [
        'Preview PDFs and Excel workbooks in the browser',
        'Use PDF text and image annotation tools and save supported changes',
        'Work with Excel sheets and save workbook changes',
        'Download or print documents and use viewer search tools'
      ]
    },
    {
      number: '05',
      title: 'Document Notes & Collaboration',
      description: 'Keep useful context with a document so teammates can understand important details.',
      duration: 'Document collaboration',
      topics: [
        'Open the Notes panel from the document viewer',
        'Add notes and review the previous notes list',
        'Identify the note author and creation date',
        'Delete a note when it is no longer needed'
      ]
    },
    {
      number: '06',
      title: 'Team, Department & Document Access Management',
      description: 'Control who can access enterprise content and keep documents organized as teams change.',
      duration: 'Team administration',
      topics: [
        'Invite colleagues and assign department access',
        'Review team members, available seats and invitation status',
        'Link or unlink users and manage department visibility',
        'Move selected documents between departments when you have permission'
      ]
    },
    {
      number: '07',
      title: 'Subscriptions & Administration',
      description: 'Understand the administrative tools used to manage enterprise subscriptions and access.',
      duration: 'Administration',
      topics: [
        'Review subscription plans, storage, payment and renewal information',
        'Review enterprise subscription approval requests',
        'Manage enterprises, departments and linked users',
        'Understand the difference between enterprise and team-member permissions'
      ]
    },
    {
      number: '08',
      title: 'Personalize Your Workspace',
      description: 'Make DocFlexly more comfortable to use across different screens and working environments.',
      duration: 'Workspace preferences',
      topics: [
        'Switch between light and dark appearance',
        'Use the responsive workspace on desktop and mobile screens',
        'Navigate the document viewer toolbar and workspace controls',
        'Contact support when you need help with an account or feature'
      ]
    }
  ];

  readonly faqs = [
    { question: 'How do I get started with DocFlexly?', answer: 'Create your account, verify your email, choose a subscription plan and submit your enterprise details. You can follow the approval status from the relevant subscription or enterprise screen.' },
    { question: 'How do I upload documents?', answer: 'Sign in, select your enterprise, open the relevant department and choose Upload File. You can upload an existing file or use the document scanner on a supported mobile device to capture pages, create a PDF and upload it. Available storage depends on your subscription plan.' },
    { question: 'Can I add notes or annotations to a document?', answer: 'Open the document and use Notes to add or review document notes. Notes show their author and date, and can be deleted. For supported PDFs, use the available annotation tools and save your changes.' },
    { question: 'Can I edit Excel workbooks in DocFlexly?', answer: 'Supported Excel workbooks can be opened in the spreadsheet viewer. Use its editing tools and Save changes to persist supported workbook updates.' },
    { question: 'How do I find a document?', answer: 'Use global search to find documents across the enterprise areas you can access. You can narrow results with available filters and use the voice assistant for voice-based search.' },
    { question: 'Can I move a document to another department?', answer: 'Users with move permission can select documents and move them to another department in the same enterprise. The Move option is only available to authorized accounts.' },
    { question: 'Why can’t I see a department or document?', answer: 'Check that you selected the correct enterprise and that your account has access to the department. Department visibility and user permissions can affect which documents appear. Contact your enterprise administrator if access should be granted.' },
    { question: 'How can I manage team access?', answer: 'Authorized enterprise administrators can invite colleagues and assign department access. Available actions depend on your role and subscription permissions.' },
    { question: 'How do I get help with a payment or subscription?', answer: 'Email info@rijintech.com with your registered email address and a brief description of the issue. Do not send passwords or payment card details.' }
  ];
}
