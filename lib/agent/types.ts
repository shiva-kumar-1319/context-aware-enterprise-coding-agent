export type PlanAction = 'explain' | 'write_code' | 'search_docs';

export type PlanStep = { action: PlanAction; detail: string };

export type Plan = { steps: PlanStep[] };

export type ExecutionStatus = 'done' | 'needs_replan';

export type ToolOutcome = { name: string; ok: boolean };

export type ExecutionResult = {
  status: ExecutionStatus;
  answer: string;
  code: string;
  notes: string;
  tools: ToolOutcome[];
};

// one planner-executor round, kept so the api and eval can report iteration counts and tool outcomes
export type AgentIteration = {
  iteration: number;
  steps: PlanStep[];
  status: ExecutionStatus | 'forced';
  notes?: string;
  tools: ToolOutcome[];
};
