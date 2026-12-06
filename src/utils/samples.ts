export interface SamplePreset {
  id: string;
  label: string;
  description: string;
  content: string;
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "engineering-sync",
    label: "Engineering (Sprint & Incident)",
    description: "Critical bug deadline, 45m tech sync, PR review, and on-call PII",
    content: `Engineering Sprint & Incident Notes:
- Fix critical auth token expiration bug by tomorrow 2 PM before release (on-call PIC: alex.rivera@acme.test, +1-555-014-8920).
- Hold technical architecture sync on Monday 10 AM for 45 mins with backend infra team.
- Review open GitHub PR backlog and staging migration checklist.
- Update API documentation for the new webhook endpoints.`
  },
  {
    id: "client-sales",
    label: "Client & Sales (Proposal)",
    description: "Client discovery call, Friday SOW deadline, and client PII",
    content: `Client & Sales Pipeline Notes:
- Jump on client discovery call Wednesday 3 PM with maya.chen@horizon-client.io (+1-555-019-4410).
- Send finalized SOW and MSA contract to maya.chen@horizon-client.io due Friday 5 PM.
- Prepare internal pricing review and follow up with legal ops before kickoff.`
  },
  {
    id: "personal-ops",
    label: "Personal / Ops (Admin)",
    description: "Vendor appointment, invoice deadline, and admin checklist",
    content: `Operations & Admin Checklist:
- Attend vendor onboarding appointment Thursday 11 AM (contact: billing@vendor-demo.io, +1-555-013-7701).
- Pay cloud hosting invoice and submit Q4 travel reimbursement by Friday 5 PM.
- Renew domain SSL certificates and clean up expired workspace seats.`
  },
  {
    id: "brain-dump",
    label: "Brain Dump / Voice Memo",
    description: "Stream-of-consciousness notes without dates (task-only view)",
    content: `I need to clean up my local docker containers and email devops@acme.test (+1-555-018-2204) about renewing the domain SSL certificates sometime soon. Also make sure to draft the onboarding checklist for new interns, refactor the database seeders, and research better error boundary patterns.`
  }
];

export const SAMPLE_NOTES = SAMPLE_PRESETS[0].content;
