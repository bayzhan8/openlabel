import { goalNames } from '../lib/scoring/goals'
import type { ScoreGoal as Goal } from '../types/product'

const shortNames: Record<Goal, string> = {
  general: 'General', 'weight-loss': 'Weight loss', 'muscle-gain': 'Muscle', 'blood-sugar': 'Blood sugar', 'heart-health': 'Heart',
}

export function GoalStrip({ goal, update }: { goal: Goal; update: (goal: Goal) => void }) {
  return <div className="goal-strip" role="group" aria-label="Scoring goal">
    {(Object.keys(shortNames) as Goal[]).map(id => <button key={id} aria-label={goalNames[id]} aria-pressed={id === goal}
      onClick={() => update(id)}>{shortNames[id]}</button>)}
  </div>
}

export function ScoreGoal({ goal, update }: { goal?: Goal; update: (goal: Goal) => void }) {
  return <label>Scoring goal
    <select value={goal ?? 'general'} onChange={event => update(event.target.value as Goal)}>
      {Object.entries(goalNames).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
  </label>
}
