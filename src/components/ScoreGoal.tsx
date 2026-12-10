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

export function ScoreGoal({ goal, update, compact = false }: { goal?: Goal; update: (goal: Goal) => void; compact?: boolean }) {
  const select = <select aria-label={compact ? 'Scoring goal' : undefined} value={goal ?? 'general'}
    onChange={event => update(event.target.value as Goal)}>
    {Object.entries(goalNames).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
  </select>
  return compact ? select : <label>Scoring goal{select}</label>
}
