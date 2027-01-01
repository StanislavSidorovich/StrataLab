// "Where this is in Fabric", folded, under the exercise of "Build the pipeline". Rows: src/core/biFabric.ts.
import { FABRIC_ROWS } from '../core/biFabric'
import { BUILD_ID, hashWithBuild } from '../core/build'

const HEADS = ['In this trainer', 'In Fabric', 'Where to click', 'Check, or the usual mistake']

export default function BiFabric() {
  return (
    <>
      <details className="mk-card bp-fabric" data-testid="bp-fabric">
        <summary>Where this is in Fabric</summary>
        <p>
          Microsoft Fabric is where you would build a pipeline like this one for real. Each row gives a step of this trainer, its
          name in Fabric and where to click: “Pipeline” is your open pipeline, and “&gt;” means “then”. Fabric changes its screens
          often, so a name or a place can differ.
        </p>
        <table>
          <thead>
            <tr>{HEADS.map((h) => <th key={h} scope="col">{h}</th>)}</tr>
          </thead>
          <tbody>
            {FABRIC_ROWS.map((r) => (
              <tr key={r.id} data-row={r.id}>
                <th scope="row">{r.step}</th>
                <td data-h={HEADS[1]}>{r.fabric}</td>
                <td data-h={HEADS[2]}>{r.path}</td>
                <td data-h="Check">{r.check}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <p className="bp-hand">
        Here you set the order. In <a href={hashWithBuild('', BUILD_ID)} data-testid="bp-hand">Build it by hand</a> you do what happens inside the steps with your own hands.
      </p>
    </>
  )
}
