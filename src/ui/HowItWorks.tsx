// The sixth cell of the Courses page: how preparing works here. Not a course card and not a link.
import './courseArt.css'

const STEPS: [string, string][] = [
  ['Read the idea', 'Short chapters with pictures.'],
  ['Try it with your hands', 'Write a query, build a pipeline, solve a case.'],
  ['Check yourself on a mock exam', 'A mark, then the answers explained.'],
]

export function HowItWorks() {
  return (
    <li className="ca-how" data-testid="courses-how">
      <h2>How it works</h2>
      <ol>
        {STEPS.map(([title, text]) => (
          <li key={title}>
            <b>{title}</b>
            <span>{text}</span>
          </li>
        ))}
      </ol>
      <p>Free, no sign-up. Your answers stay in your browser.</p>
    </li>
  )
}
