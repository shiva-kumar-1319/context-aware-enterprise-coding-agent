// page text for the committed sample engineering runbook; page numbers are the citation ground truth
export const RUNBOOK_PAGES: string[] = [
  [
    'Acme Engineering Runbook - Development Workflow',
    'Runtime and Local Setup',
    'Engineers must use Node.js 24 for local development and production builds. Download dependencies with npm ci instead of npm install so the lockfile is respected. Start the local server with npm run dev and open port 3000. A local PostgreSQL and pgvector instance is required for document search.',
    'Branching and Pull Requests',
    'The main branch is protected and only accepts changes through pull requests. Name feature branches feat/<ticket>, bugfix branches fix/<ticket>, and release branches release/<version>. Before requesting review, run npm run typecheck, npm run lint, and npm run build locally. Every pull request must link to a ticket and include a short test plan.',
  ].join('\n'),
  [
    'Deployment and Rollback',
    'Production Deployments',
    'Production deploys run automatically from main through GitHub Actions after all checks pass. Every release is tagged vMAJOR.MINOR.PATCH by the release manager. Deployments start as a canary release that serves ten percent of traffic for fifteen minutes. If error rates stay below one percent, the release moves to full traffic. Database migrations must be backward compatible and always run before the new application version is deployed.',
    'Rolling Back',
    'When a deployment degrades service, roll back first and investigate later. The rollback target is five minutes from the decision to revert. Revert the offending commit on main and re-run the deploy workflow, or use the release tag to start the previous version. Feature flags live in config/flags.json and can disable a new code path without a redeploy.',
  ].join('\n'),
  [
    'On-Call and Incident Severity',
    'Severity Levels',
    'Acme uses four severity levels. Severity one means customers cannot use a core product and requires an incident commander to be assigned within ten minutes. Severity one acknowledgements and initial updates follow the employee handbook: acknowledge the alert within fifteen minutes and post an initial update within thirty minutes. Severity two means degraded service for many customers and requires a response within one hour. Severity three is a limited issue handled the next business day. Severity four is a question or cosmetic defect.',
    'Incident Process and Postmortems',
    'Every severity one and severity two incident opens a bridge channel named #inc-<number> and gets a shared incident doc. The incident commander coordinates responders and communications but does not debug alone. After service is restored, write a blame-free postmortem within five business days of the incident for every severity one and severity two event. Postmortems list contributing factors, customer impact, and follow-up actions with named owners.',
  ].join('\n'),
  [
    'Data Retention and Backups',
    'Retention Schedule',
    'Production database backups are retained for thirty-five days in encrypted storage. Audit logs are retained for four hundred days to support security investigations and compliance reviews. Customer deletion requests must be completed within thirty days across production systems and backups. Product analytics events are retained for thirteen months and then deleted automatically. Application logs are kept for ninety days. Data at rest is encrypted with AES-256 and data in transit uses TLS 1.3.',
    'Backup Restores and Staging Data',
    'Restore tests run quarterly and the results are recorded in the compliance tracker. Staging databases are refreshed weekly from a sanitized copy of production, where customer identifiers are replaced with synthetic values. Engineers must never copy production data onto laptops or personal cloud accounts.',
  ].join('\n'),
  [
    'Access Management',
    'Least Privilege and Single Sign-On',
    'All engineers use single sign-on with hardware security keys. Shared accounts and password sharing are forbidden. Access to production databases requires approval from the engineering manager and expires automatically after eight hours. Production shell access is granted through the break-glass role only during an active severity one or severity two incident. Access reviews run quarterly, and anyone who changes teams loses previous role permissions within one business day.',
    'Secrets and Rotation',
    'API keys, signing secrets, and database credentials are stored in the company vault and must never be placed in source control, tickets, or chat. Secrets are rotated every ninety days by the owning service team, and immediately if a leak is suspected. Each service owns an inventory of the secrets it consumes.',
  ].join('\n'),
  [
    'Coding Standards and AI Assistant Usage',
    'Code Quality',
    'TypeScript runs in strict mode and every new function needs a focused test. Prefer small modules under one hundred lines with one job per function. Do not commit commented-out code or unused exports. User-facing errors must be clear and must never expose stack traces or secrets.',
    'AI-Generated Code',
    'AI assistants may draft code and tests, but a human engineer remains responsible for reviewing every generated line before merge. Generated code must follow the same review, testing, and security rules as handwritten code. Never paste customer data, credentials, or confidential documents into an AI tool. When an assistant writes files, keep its workspace out of git and delete throwaway output after the task.',
  ].join('\n'),
  [
    'Support and Customer Escalation',
    'Support Hours',
    'The support desk is staffed Monday through Friday from 8 AM to 8 PM Eastern Time. Outside those hours, the on-call engineer handles severity one and severity two alerts through PagerDuty, while lower severity tickets queue for the next business day. Support engineers triage every new ticket within two business hours.',
    'Service Level Targets',
    'Enterprise plans receive a first response within one hour for severity one or two cases. Business plans receive a first response within four business hours. Starter plans receive a first response within two business days. Customers can escalate an open case by emailing escalation@acme.test and quoting the case number. A manager replies to every escalation within one business day.',
  ].join('\n'),
];
