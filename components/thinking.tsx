import type { AgentIteration, PlanStep } from '@/lib/agent/types';

type Props = { rounds: AgentIteration[] };

function StepList({ steps }: { steps: PlanStep[] }) {
  if (!steps.length) return null;
  return (
    <ul className="steps">
      {steps.map((step, index) => (
        <li key={index}>
          <code>{step.action}</code>
          <span>{step.detail}</span>
        </li>
      ))}
    </ul>
  );
}

// native details keeps the panel collapsed until the user chooses to inspect the plan
export function Thinking({ rounds }: Props) {
  if (!rounds.length) return null;
  const count = rounds.filter((round) => round.status !== 'forced').length;
  return (
    <details className="thinking">
      <summary>
        Thinking · {count} planner round{count === 1 ? '' : 's'}
      </summary>
      <ol className="rounds">
        {rounds.map((round) => (
          <li key={round.iteration}>
            <p className="round-status">
              Round {round.iteration} · {round.status.replace('_', ' ')}
            </p>
            <StepList steps={round.steps} />
            {round.notes && <p className="round-notes">{round.notes}</p>}
          </li>
        ))}
      </ol>
    </details>
  );
}
