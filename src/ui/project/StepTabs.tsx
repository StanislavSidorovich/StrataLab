// The tabs over a project: "Start here" (read), "Rules" (numbered, with their state) and "Finish" (read, after the rules).
import { BookOpen, Check } from 'lucide-react'
import type { CSSProperties } from 'react'
import { LEVEL_NAME, levelDots } from '../../core/projectLevels'
import { GROUP_NAME, ruleNumber, started, stepGroups } from '../../core/projectSteps'
import { projectHash, stepDone, type Progress } from '../../core/triggerProject'
import type { ProjectStep } from '../../data/triggerProject/types'
import { langOf } from '../../core/projectTranslation'

export function StepTabs({ route, steps, current, progress, ready }: { route: string; steps: readonly ProjectStep[]; current: ProjectStep; progress: Progress; ready: (s: ProjectStep) => boolean }) {
  return (
    <nav className="tp-groups" aria-label="Steps of the project" data-testid="project-steps">
      {stepGroups(steps).map((g) => {
        const rules = g.steps.filter((s) => !s.read)
        const done = rules.filter((s) => stepDone(s, progress[s.id])).length
        // at most six in a row: a long project goes on a second line
        const columns = g.steps.length > 6 ? Math.ceil(g.steps.length / 2) : g.steps.length
        return (
          <div key={g.id} className="tp-group" data-group={g.id} style={{ '--tp-n': columns } as CSSProperties}>
            <p className="tp-group-h" id={`tp-group-${g.id}`}><b>{GROUP_NAME[g.id]}</b>{!!rules.length && <span className="mk-muted" data-testid="rules-done">{done} of {rules.length} done</span>}</p>
            <ol className="tp-steps" aria-labelledby={`tp-group-${g.id}`}>
              {g.steps.map((s) => {
                const mine = progress[s.id]
                const finished = stepDone(s, mine)
                const n = ruleNumber(steps, s)
                const level = mine?.passed ? mine.passed.level : mine?.level
                const named = level && level !== 'blank' ? <>{LEVEL_NAME[level]} <span aria-hidden="true">{levelDots(level)}</span></> : null
                const state = !ready(s) ? 'coming soon'
                  : s.read ? <>{finished ? 'read' : 'to read'}</>
                    : finished ? <>done{named && <> · {named}</>}</>
                      : started(mine) ? <>started{named && <> · {named}</>}</> : 'not started'
                return (
                  <li key={s.id}>
                    <a className="tp-step" href={projectHash(route, s.id)} aria-current={s === current ? 'step' : undefined} data-read={s.read ? true : undefined} data-done={finished ? mine?.passed?.from ?? 'read' : undefined} data-soon={!ready(s) || undefined} data-started={!finished && started(mine) || undefined}>
                      <span className="tp-step-n">{finished ? <Check size={13} aria-label="done" /> : n || <BookOpen size={12} aria-hidden="true" />}</span>
                      <span className="tp-step-t"><span lang={langOf(s.title)}>{s.title}</span> <span className="tp-step-state">{state}</span></span>
                    </a>
                  </li>
                )
              })}
            </ol>
          </div>
        )
      })}
    </nav>
  )
}
