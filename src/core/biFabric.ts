// "Where this is in Fabric": under the exercise of "Build the pipeline" (src/ui/BiFabric.tsx). One row for each kind of
// step of the three levels and for the actions around them. Names and reasons follow chapters 5 to 7 of the theory.
// A path is the words on Fabric's screens in the order you click them; `Pipeline` is the open pipeline editor.
import type { BlockId } from './biPipeline'

export interface FabricRow {
  id: string
  /** the step in this trainer */
  step: string
  /** what Fabric calls it */
  fabric: string
  path: string
  /** what to check there, or the usual mistake */
  check: string
  /** the blocks of the exercise this row is about; none for an action around them */
  blocks: BlockId[]
}

export const FABRIC_ROWS: FabricRow[] = [
  {
    id: 'create',
    step: 'Make a new pipeline',
    fabric: 'Pipeline',
    path: 'Workspace > + New item > Pipeline',
    check: 'A workspace is the folder that holds your items. Give the pipeline a name that says what it loads.',
    blocks: [],
  },
  {
    id: 'empty',
    step: 'Empty the staging or warehouse tables',
    fabric: 'Script activity',
    path: 'Pipeline > Activities > Script > Settings',
    check: 'Check the connection: staging and warehouse are two different places. Write the command that deletes the rows (TRUNCATE TABLE or DELETE FROM), one for each table.',
    blocks: ['clearStg', 'clearDw'],
  },
  {
    id: 'files',
    step: 'Load the CSV files into staging',
    fabric: 'Copy data activity',
    path: 'Pipeline > Activities > Copy data > Add copy data activity > Source, then Destination',
    check: 'One activity for each file. In Source choose the format DelimitedText and tick First row as header. Binary would copy the file without reading its columns.',
    blocks: ['copy'],
  },
  {
    id: 'checks',
    step: 'Quality checks on staging',
    fabric: 'Script activity',
    path: 'Pipeline > Activities > Script > Settings',
    check: 'A script that only writes FAIL into quality_log still succeeds, so On success lets the next step start. Before the warehouse load, count the FAIL rows. To stop a pipeline by itself, make it end in an error, for example with a Fail activity after a condition.',
    blocks: ['check'],
  },
  {
    id: 'dim-copy',
    step: 'Load a dimension with Copy data',
    fabric: 'Copy data activity',
    path: 'Pipeline > Activities > Copy data > Source, then Destination, then Mapping > Import schemas',
    check: 'Write behavior Insert adds rows on top, so the table must be emptied first. Check that every column is mapped. New surrogate keys (the warehouse’s own row numbers) come from the query in Source.',
    blocks: ['dStation', 'dDate'],
  },
  {
    id: 'dim-flow',
    step: 'Load a dimension with a dataflow',
    fabric: 'Dataflow activity that runs a Dataflow Gen2',
    path: 'Pipeline > Activities > Dataflow > Settings > Dataflow; in the dataflow: data destination > Update method > Append > Save & close',
    check: 'Saving a dataflow does not reload the table: a run does. Inside a pipeline use Save & close, so that the pipeline decides when it runs.',
    blocks: ['dBike', 'dCustomer'],
  },
  {
    id: 'wait',
    step: 'Wait for the dimensions',
    fabric: 'Wait activity',
    path: 'Pipeline > Activities > ... > Wait',
    check: 'Draw an arrow from every load it must wait for into this block. One missing arrow and the next step does not wait for that load.',
    blocks: ['wait'],
  },
  {
    id: 'fact',
    step: 'Load the facts and look up the keys',
    fabric: 'Dataflow activity; the lookup is Merge queries inside the Dataflow Gen2',
    path: 'Pipeline > Activities > Dataflow > Settings > + New; in the dataflow: Home > Combine > Merge queries, once for each dimension',
    check: 'Keep the new surrogate keys, not the codes from the files, and set the Update method to Append. Look for empty keys (null): a row that found no match.',
    blocks: ['fact'],
  },
  {
    id: 'success',
    step: 'Draw an On success arrow',
    fabric: 'On success',
    path: 'Pipeline > drag the green check mark on the right edge of one block onto the next',
    check: 'Two blocks with no arrow between them run at the same time, wherever they stand.',
    blocks: [],
  },
  {
    id: 'run',
    step: 'Run',
    fabric: 'Run',
    path: 'Pipeline > Save, then Home > Run (or the Run tab)',
    check: 'Save first: unsaved changes are lost when you close the pipeline.',
    blocks: [],
  },
  {
    id: 'output',
    step: 'Read what happened',
    fabric: 'Output, Pipeline status',
    path: 'Pipeline > Output tab',
    check: 'Look for Succeeded on every activity. Green only means that no step raised an error: count the rows as well.',
    blocks: [],
  },
  {
    id: 'schedule',
    step: 'Run it every night',
    fabric: 'Schedule',
    path: 'Pipeline > Home > Schedule > + Add schedule',
    check: 'Set how often, the time zone, and both a start date and an end date.',
    blocks: [],
  },
]
