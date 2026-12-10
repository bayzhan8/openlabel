import { goalNames } from '../lib/scoring/goals'
import type { ScoreGoal as Goal } from '../types/product'

export function ScoreGoal({ goal, update }: { goal?: Goal; update: (goal: Goal) => void }) {
  return <label>Scoring goal
    <select value={goal ?? 'general'} onChange={event => update(event.target.value as Goal)}>
      {Object.entries(goalNames).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
  </label>
}
