export type PlanAction = 'explain' | 'write_code' | 'search_docs';

export type PlanStep = { action: PlanAction; detail: string };

export type Plan = { steps: PlanStep[] };

export type ExecutionStatus = 'done' | 'needs_replan';

export type ExecutionResult = {
  status: ExecutionStatus;
  answer: string;
  code: string;
  notes: string;
};

// one planner-executor round, kept so the ui can show the thinking trail before the answer
export type AgentIteration = {
  iteration: number;
  steps: PlanStep[];
  status: ExecutionStatus | 'forced';
  notes?: string;
};

export type AgentSource = { documentId: string; documentName: string; page: number };

export type AgentResponse = {
  answer?: string;
  code?: string;
  sources?: AgentSource[];
  iterations?: AgentIteration[];
  error?: string;
};
