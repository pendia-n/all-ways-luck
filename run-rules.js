export const MAX_LOSSES = 3;

export function lossFee(rounds) {
  if (rounds <= 5) return 10;
  if (rounds <= 10) return 5;
  return 0;
}

export function recordOutcome(run, outcome) {
  run.rounds ??= run.wins ?? 0;
  run.failures ??= 0;
  if (outcome === 'tie') return { ended: false, failures: run.failures, rounds: run.rounds };
  run.rounds++;
  if (outcome === 'win') {
    run.wins++;
    return { ended: false, failures: run.failures, rounds: run.rounds };
  }
  if (outcome === 'loss') run.failures++;
  return { ended: run.failures >= MAX_LOSSES, failures: run.failures, rounds: run.rounds };
}
