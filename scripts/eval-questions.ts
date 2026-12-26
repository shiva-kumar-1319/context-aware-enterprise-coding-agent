export type EvalQuestion = {
  question: string;
  document: 'sample-company-policy.pdf' | 'sample-engineering-runbook.pdf';
  pages: number[];
};

// 20 fixed questions; pages are the ground-truth evidence pages used for precision and citation scoring
export const QUESTIONS: EvalQuestion[] = [
  { question: 'How many days each week may employees work remotely?', document: 'sample-company-policy.pdf', pages: [1] },
  { question: 'What are the core hours employees must be available?', document: 'sample-company-policy.pdf', pages: [1] },
  { question: 'Who must approve requests for additional remote work days?', document: 'sample-company-policy.pdf', pages: [1] },
  { question: 'Where and how quickly must suspected security incidents be reported?', document: 'sample-company-policy.pdf', pages: [2] },
  { question: 'Should employees investigate a security incident on their own?', document: 'sample-company-policy.pdf', pages: [2] },
  { question: 'Which kinds of information are treated as confidential?', document: 'sample-company-policy.pdf', pages: [2] },
  { question: 'How many approvals do production changes require?', document: 'sample-company-policy.pdf', pages: [3] },
  { question: 'When may a critical security fix use an expedited one-review approval?', document: 'sample-company-policy.pdf', pages: [3] },
  { question: 'For a severity-one incident, when must the alert be acknowledged and the first update be posted?', document: 'sample-company-policy.pdf', pages: [3] },
  {
    question: 'Write a TypeScript function isExpeditedFix(criticalSecurityFix: boolean): boolean that follows the handbook approval rule.',
    document: 'sample-company-policy.pdf',
    pages: [3],
  },
  { question: 'Which Node.js version must engineers use for local development and production builds?', document: 'sample-engineering-runbook.pdf', pages: [1] },
  {
    question: 'Write a TypeScript function branchPrefix(kind: "feature" | "bugfix" | "release"): string for the runbook branch names.',
    document: 'sample-engineering-runbook.pdf',
    pages: [1],
  },
  { question: 'How long does the canary phase serve ten percent of traffic before full rollout?', document: 'sample-engineering-runbook.pdf', pages: [2] },
  { question: 'What is the rollback target time after deciding to revert a bad deployment?', document: 'sample-engineering-runbook.pdf', pages: [2] },
  { question: 'Within how many minutes must an incident commander be assigned for a severity one incident?', document: 'sample-engineering-runbook.pdf', pages: [3] },
  { question: 'When is a blame-free postmortem due after a severity one or severity two incident?', document: 'sample-engineering-runbook.pdf', pages: [3] },
  { question: 'How long are production database backups retained?', document: 'sample-engineering-runbook.pdf', pages: [4] },
  { question: 'How long are audit logs retained?', document: 'sample-engineering-runbook.pdf', pages: [4] },
  { question: 'Within how many days must customer deletion requests be completed?', document: 'sample-engineering-runbook.pdf', pages: [4] },
  {
    question: 'Write a TypeScript function accessExpiresAt(grantedAt: Date): Date for the runbook production database access window.',
    document: 'sample-engineering-runbook.pdf',
    pages: [5],
  },
];
