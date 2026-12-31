// "BPM: Theory in short" (`#course=bpm&theory=<chapter>&tab=<tab>`, src/ui/BpmTheory.tsx): chapters 1-8 of a Business Process
// Management course, 3 and 6 in two parts each, on the screen shared with the other courses (src/core/dmShort.ts). Unofficial,
// in our own words with our own examples (a bike shop, a library, a gym): no course cases, exercises or slide text.
// Figures: figures/*.svg, by scripts/bpm-short-figures.py. "Read more" leads to the mock exam's questions of the chapter.
import type { ShortChapter } from '../../core/dmShort'

/** a small table of rows; cells are our own HTML */
const data = (head: string[], rows: string[][]) =>
  `<div class="th-scroll"><table class="th-data"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
/** a table that turns into cards on a phone */
const scores = (head: string[], rows: string[][]) =>
  `<table class="th-scores"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${first}</th>${rest.map((c, i) => `<td data-h="${head[i + 1]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
/** the main ideas, each with its small picture when one helps */
const ideas = (list: [string, string?][]) =>
  `<ol class="ideas ideas-fig">${list.map(([t, f]) => `<li><div class="th-idea"><div>${t}</div>${f ? `<!--fig:${f}-->` : ''}</div></li>`).join('')}</ol>`
/** pictures in a row (one column on a phone), each with a heading and a line under it */
const cards = (list: [string, string, string][]) => `<div class="th-grid th-three">${list.map(([title, fig, note]) => `<div><p><b>${title}</b></p><!--fig:${fig}--><p class="note">${note}</p></div>`).join('')}</div>`
const steps = (list: string[]) => `<ol class="th-steps">${list.map((s) => `<li>${s}</li>`).join('')}</ol>`
/** the technique: the sentence first, then the steps */
const howto = (sentence: string, body: string) => `<p><b>${sentence}</b></p>${body}`
/** text on the left, a picture on the right */
const split = (a: string, b: string) => `<div class="th-split"><div>${a}</div>${b}</div>`
/** a formula on a line of its own */
const f = (s: string) => `<p class="th-formula">${s}</p>`
const where = (text: string) => `<p class="note"><b>Where to read in the course:</b> ${text}</p>`

const intro: ShortChapter = {
  id: 'ch1',
  num: '1',
  title: 'Introduction to BPM',
  minutes: 6,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>BPM manages whole processes, not single tasks.</b> Business Process Management is a set of methods to discover, analyze, redesign, run and monitor processes. A process creates value for at least one customer.'],
    ['<b>A process has parts you can name.</b> <i>Events</i> happen and take no time, <i>activities</i> are work that takes time (a <i>task</i> is one unit of it), plus decision points, actors and outcomes (positive or negative).', 'parts'],
    ['<b>The lifecycle is a circle.</b> Six phases. Without monitoring a process gets worse, so the last phase feeds the next round.'],
    ['<b>Think in processes, not departments.</b> Departments that each optimise their own work can slow the whole flow. In a well known case Ford needed far fewer people in accounts payable after redesigning the whole purchasing flow, not one department.'],
    ['<b>Performance is measured</b> by time, cost, quality and flexibility. Automating an efficient process makes it more efficient; automating a bad one produces waste faster.'],
  ]),
  topics: [
    {
      id: 'lifecycle',
      label: 'Lifecycle',
      title: 'The BPM lifecycle',
      html: split(
        '<p><b>BPM</b> (Business Process Management) improves a process in a circle of six phases. Read a row as: the phase, what happens, and what it hands on. <b>As-is</b> is the process as it works today, <b>to-be</b> as it should work.</p>' +
        scores(['Phase', 'What happens', 'Output'], [
          ['Identification', 'Pick the processes and set their scope', 'Process architecture'],
          ['Discovery', 'Document how the process works today', 'As-is model'],
          ['Analysis', 'Find problems and measure them', 'Weaknesses and their impact'],
          ['Redesign', 'Choose changes that fix them', 'To-be model'],
          ['Implementation', 'Change how people work (change management) and IT (automation)', 'Running process'],
          ['Monitoring and controlling', 'Watch the data, adjust', 'Performance and conformance insights'],
        ]),
        '<!--fig:lifecycle-->',
      ),
    },
    {
      id: 'types',
      label: 'Process types',
      title: 'Five common process types, by start and end',
      html: '<p>Five common processes, each known by how it starts and how it ends: "order-to-cash" runs from a customer’s order to the money.</p>' + scores(['Type', 'Starts with', 'Ends with'], [
        ['Quote-to-order', 'A supplier gets a request for a price', 'The customer places an order'],
        ['Order-to-cash', 'A customer places an order', 'Goods delivered and paid'],
        ['Procure-to-pay', 'An employee needs to buy something', 'Goods received and paid for'],
        ['Issue-to-resolution', 'Someone reports a problem', 'The problem is solved'],
        ['Application-to-approval', 'Someone asks for a benefit or a permit', 'Accepted or refused'],
      ]),
    },
  ],
  mix: [
    { a: 'Event', x: 'Happens in an instant, no work: "Invoice received".', b: 'Activity', y: 'Takes time and work: "Check invoice".' },
    { a: 'CPI', x: 'Continuous Process Improvement: keeps the structure, fixes one issue at a time.', b: 'BPR', y: 'Business Process Reengineering: questions the assumptions and rebuilds, for a breakthrough.' },
    { a: 'BPM', x: 'The whole lifecycle, again and again.', b: 'BPR', y: 'One radical redesign.' },
    { a: 'Process owner', x: 'Accountable for the results of one process.', b: 'Participant', y: 'Does the activities day to day.' },
  ],
  reminder: '<h3>Method</h3><p>Read the start event and the end. <i>A student sends an application, the university answers yes or no</i> is application-to-approval. Its owner is accountable; measures: days to a decision, cost per application, share of wrong decisions.</p>',
  question: 'A member of a gym reports that the entry card stopped working. The case ends when the card opens the door again. The manager says it takes too long. <b>(a)</b> What type of process is it? <b>(b)</b> Who is accountable for the slow results? <b>(c)</b> Name one time, one cost and one quality measure.',
  answer: '<ol><li><b>Issue-to-resolution:</b> it starts with a problem and ends when it is solved.</li><li><b>The process owner</b>, not the reception staff (they are participants).</li><li>Time: hours from report to fix (cycle time). Cost: cost per solved card. Quality: share of cards that fail again within a week.</li></ol>',
  also: [
    { term: 'Why BPR lost favour in the late 1990s', text: 'The name was misused, the changes were too radical, and IT was not ready to support them.' },
    { term: 'Other roles', text: 'Analysts model and analyze processes; system engineers turn requirements into systems; a BPM group keeps the BPM culture.' },
  ],
  extra: where('Chapter 1: parts and types (p. 9-14), functional organisation and reengineering (p. 19-33), lifecycle (p. 34-50), roles (p. 52).'),
  links: [],
}

const identification: ShortChapter = {
  id: 'ch2',
  num: '2',
  title: 'Process identification',
  minutes: 7,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>Identification comes first.</b> Managing every process costs money, so decide which ones matter. The result is a <i>process architecture</i>: which processes exist and how they relate.'],
    ['<b>Two phases.</b> <i>Designation</i>: list the processes and set their borders. <i>Evaluation</i>: rank them by strategic importance, health (how badly they work) and feasibility of improving them.'],
    ['<b>Three groups</b> (after Porter). Core processes bring value to external customers, support processes feed other processes, management processes set direction.', 'landscape'],
    ['<b>Scope is a trade-off.</b> A few broad processes: more impact, harder to model and change. Many narrow ones: each easier, less impact. It is common to combine both.'],
    ['<b>A matrix helps build the architecture.</b> Case types in columns, business functions in rows, then split the big block by clear rules.', 'matrix'],
  ]),
  topics: [
    {
      id: 'levels',
      label: 'Levels and matrix',
      title: 'Three levels, and how to build the architecture',
      html: split(
        `<p>A <b>process architecture</b> is the map of an organisation’s processes and how they relate.</p><p><b>Four steps</b> (Dijkman and others, 2011): find the <i>case types</i> (what is handled: products, services, channels, customers), then the <i>functions</i> done for each, draw the case/function matrix (an X means this function is done for this case type), and split the matrix into processes. Ready lists of functions (for example the APQC framework) help to start.</p>`,
        '<!--fig:levels-->',
      ),
    },
    {
      id: 'split',
      label: 'Split rules',
      title: 'Eight rules for splitting a process',
      html:
        '<p>When is one process really two? Each rule names a change where you cut the case/function matrix (tab Levels and matrix: case types are its columns, functions its rows).</p>' +
        scores(['#', 'Split when', 'Cut'], [
          ['1', 'the thing that moves through the process changes (another flow object)', 'vertically'],
          ['2', 'the number of those things changes (one case, then a batch)', 'vertically'],
          ['3', 'the transaction moves to another stage (asking, agreeing, doing, accepting)', 'vertically'],
          ['4', 'parts happen at different times (per request, per day, per month)', 'vertically'],
          ['5', 'it is done differently at different places', 'horizontally'],
          ['6', 'it differs along another relevant dimension', 'horizontally'],
          ['7', 'a reference model splits it', 'as the model does'],
          ['8', 'one case type needs many more functions than another', 'horizontally'],
        ]) + '<p class="note">Vertical cut: between stages in time. Horizontal cut: between case types (the columns).</p>',
    },
  ],
  mix: [
    { a: 'Designation', x: 'List and scope all processes.', b: 'Evaluation', y: 'Decide which to manage first.' },
    { a: 'Core', x: 'An external customer gets the value.', b: 'Support', y: 'Serves other processes (hiring, IT).' },
    { a: 'Support', x: 'Gives resources.', b: 'Management', y: 'Gives direction, rules and practices.' },
    { a: 'Importance', x: 'How much it matters for the strategy.', b: 'Dysfunction', y: 'How badly it works today (feasibility asks whether improving it is realistic).' },
    { a: 'Case type', x: 'What is handled: the columns of the matrix.', b: 'Function', y: 'What the organisation does: the rows.' },
  ],
  reminder: '<h3>Method</h3><p>Go down the eight rules and stop on every "yes". <i>A restaurant takes one order at a time, then bakes pizzas in batches of ten</i>: the number of flow objects changes (rule 2), so cut vertically.</p>',
  question: 'A gym has one "membership" process. A person applies once and gets an answer, then is charged every month for years. Both parts use the same member file and work the same way in two towns. <b>Should you split it? By which rule, and which way?</b>',
  answer: '<ol><li>The flow object is the same member file, so not rule 1.</li><li>Joining happens once, charging every month: <b>rule 4</b>, split vertically into "membership application" and "monthly billing". Rule 3 also fits: agreeing and doing are different stages.</li><li>Both towns work the same way, so no split by place: rule 5 needs a different way of working, not only distance.</li></ol>',
  also: [
    { term: 'Relations between processes', text: 'Specialization (a general process and its variants), horizontal (one feeds the next in the value chain), vertical (a main process and its sub-processes).' },
    { term: 'Ways identification fails', text: 'Unclear purpose, scope too narrow (the causes stay outside) or too wide, done in isolation, wrong or uninformed stakeholders.' },
  ],
  extra: where('Chapter 2: phases (p. 4-7), process groups (p. 8-14), scope and relations (p. 15-19), evaluation (p. 20-22), levels and matrix (p. 23-32), split rules (p. 33-49), limits (p. 50).'),
  links: [],
}

const flowChapter: ShortChapter = {
  id: 'ch3a',
  num: '3a',
  title: 'BPMN: flow and gateways',
  minutes: 7,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>A token shows where a case is.</b> A start event creates a token, an end event removes it. Read a model by moving tokens along the sequence flows.'],
    ['<b>Gateways split and join.</b> A split gateway opens branches, a join gateway merges them. Join with the same type you split with.'],
    ['<b>Repetition needs XOR on both sides:</b> an XOR join where the loop is entered, an XOR split where you decide to go back.', 'loop'],
    ['<b>Label everything.</b> Activity = verb + noun ("Send invoice"). Event = noun + past participle ("Invoice sent"). Process name = a noun ("order fulfillment").'],
    ['<b>Use an OR join only when you must</b>: it is harder to understand. A gateway may be left out: an AND split right after an activity, an XOR join right before one (two flows into one box).'],
  ]),
  topics: [
    {
      id: 'gateways',
      label: 'Gateways',
      title: 'The three gateways',
      html:
        '<p>A <b>gateway</b> splits the flow into branches or joins them again. A <b>token</b> is an imagined marker that shows where a case is now.</p>' +
        cards([
          ['XOR (exclusive)', 'gw-xor', 'Exactly one of A or B. The join passes each token straight on.'],
          ['AND (parallel)', 'gw-and', 'Both A and B. The join waits for both.'],
          ['OR (inclusive)', 'gw-or', 'One or more of A and B (both conditions may be true). The join waits for the ones taken.'],
        ]) + '<p class="note">Rounded box = activity; diamond = gateway; thin circle = start event; thick circle = end event; solid arrow = sequence flow. A small slash across an XOR or OR branch marks the default path.</p>',
    },
    {
      id: 'errors',
      label: 'Two errors',
      title: 'The two classic mistakes',
      html:
        '<p>Both mistakes come from a split and a join of different kinds. A <b>token</b> marks where a case is now.</p>' +
        cards([
          ['XOR split, AND join: deadlock', 'trap-deadlock', 'Only one token arrives; the AND join waits forever.'],
          ['AND split, XOR join: lack of synchronization', 'trap-sync', 'Two tokens pass one by one; everything after runs twice.'],
        ]) + '<p><b>Livelock</b> is a third trap: a loop with no way out (for example an AND split used to go back).</p>',
    },
  ],
  mix: [
    { a: 'XOR split', x: 'The conditions exclude each other.', b: 'OR split', y: 'Several conditions can be true at once.' },
    { a: 'AND join', x: 'Waits for all incoming tokens.', b: 'XOR join', y: 'Passes each token as it comes.' },
    { a: 'Activity label', x: '"Check invoice".', b: 'Event label', y: '"Invoice checked".' },
    { a: 'Syntax', x: 'The rules for combining elements.', b: 'Semantics', y: 'What each element means.' },
    { a: 'Deadlock', x: 'A token waits for something that will never come.', b: 'Lack of synchronization', y: 'Branches are not merged, so later work runs more than once.' },
  ],
  reminder: '<h3>Method</h3><p>Count tokens. <i>XOR split to "Approve" or "Reject" closed by an AND join</i>: one token arrives, the join waits for two, deadlock.</p>',
  question: 'A library receives a loan request. An <b>AND split</b> starts "Find the book" and "Check the library card". Both branches enter an <b>XOR join</b>, then "Hand over the book" and the end. <b>How many times does "Hand over the book" run for one request, and how do you fix it?</b>',
  answer: '<ol><li>The AND split makes 2 tokens.</li><li>The XOR join passes each as it arrives, so <b>"Hand over the book" runs twice</b> and the end is reached twice (lack of synchronization).</li><li>Fix: replace the XOR join with an <b>AND join</b>.</li></ol>',
  also: [
    { term: 'A model has three properties', text: 'It maps something real, it leaves details out (abstraction), and it fits its purpose.' },
    { term: 'Vocabulary and notation', text: 'The set of elements, and how they are drawn.' },
  ],
  extra: where('Chapter 3: first steps, labels and tokens (p. 4-9), XOR (p. 10-18), AND (p. 19-29), OR (p. 30-40), loops (p. 41-44), vocabulary and syntax (p. 45).'),
  links: [],
}

const events: ShortChapter = {
  id: 'ch3b',
  num: '3b',
  title: 'BPMN: lanes and events',
  minutes: 9,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>Pools are participants, lanes are parts of them.</b> A pool is often an organisation, a lane a department, role or system. A sequence flow never crosses a pool border.'],
    ['<b>Pools talk only by message flows.</b> A <i>white box</i> pool shows its steps and a message may reach an activity inside; a <i>black box</i> pool is empty and the message stops at its border.'],
    ['<b>Lanes matter for placement.</b> Put each activity in the right lane. An XOR or OR split sits in the lane of the activity before it; AND splits and joins can be anywhere.'],
    ['<b>Events: position, trigger, direction.</b> Thin, double and thick borders mean start, intermediate and end. An empty icon catches, a dark icon throws.'],
    ['<b>Exceptions have three shapes:</b> abort everything (terminate), interrupt an activity (a boundary event: message, error, timer), or run beside it (dashed boundary).'],
    ['<b>Hide detail in sub-processes</b> when a model passes about 30 elements. Start with a simple top level and add detail level by level.'],
  ]),
  topics: [
    {
      id: 'pools',
      label: 'Pools and lanes',
      title: 'Pools, lanes and messages',
      html: split(
        '<p>A <b>pool</b> is a whole party (a customer, a shop); a <b>lane</b> is a role or unit inside a pool. Work moves inside a pool along sequence flow; pools talk only by message flow (dashed).</p><p>A required input <i>data object</i> must exist before an activity can start; outputs affect tokens only indirectly. Add data only when the model needs it.</p>',
        '<!--fig:pools-->',
      ),
    },
    {
      id: 'symbols',
      label: 'Symbols',
      title: 'BPMN symbols that look alike',
      html: '<div class="th-grid th-two"><!--fig:sym-events--><!--fig:sym-other--></div>',
    },
    {
      id: 'racing',
      label: 'Racing events',
      title: 'Who decides: data or the outside world',
      html: split(
        '<p>An <b>XOR split</b> decides at once from data the process has. An <b>event-based gateway</b> waits: the first event that happens chooses the branch.</p><p>If one party decides and the other waits for the answer, the waiting side needs an event-based gateway, otherwise the two pools can deadlock.</p>',
        '<!--fig:eventgate-->',
      ),
    },
  ],
  mix: [
    { a: 'Pool', x: 'A participant: a whole party.', b: 'Lane', y: 'A role or unit inside a pool.' },
    { a: 'XOR gateway', x: 'Data decides immediately.', b: 'Event-based gateway', y: 'The first event wins, later.' },
    { a: 'Message event', x: 'Only the message happens.', b: 'Send or receive task', y: 'Sending or receiving is real work.' },
    { a: 'Terminate end', x: 'Kills every token on the current level (inside a sub-process only that sub-process).', b: 'Error end', y: 'Throws an error to the border of the parent.' },
    { a: 'Interrupting', x: 'The activity stops and the exception path runs.', b: 'Non-interrupting', y: 'The activity goes on; an extra path runs beside it.' },
  ],
  reminder: '<h3>Method</h3><p>Ask (1) what triggers it (time, message, error) and (2) does the activity stop? <i>A customer cancels while the bike is being fixed</i>: a message boundary event, interrupting.</p>',
  question: 'Which event do you attach? <b>(a)</b> "Wait for the deposit" gives up after 3 days and the booking is cancelled. <b>(b)</b> While "Repair bike" runs, the customer may send a new phone number; the repair goes on. <b>(c)</b> Inside "Order part" the supplier has no stock and the process jumps to a recovery step.',
  answer: '<ol><li>A <b>timer</b> boundary event, <b>interrupting</b> (solid double border).</li><li>A <b>message</b> boundary event, <b>non-interrupting</b> (dashed double border).</li><li>An <b>error</b> boundary event on the sub-process; errors always interrupt. An error end event inside throws it.</li></ol>',
  also: [
    { term: 'Short forms', text: 'A send task followed by a plain end can be drawn as a message end. A message start is not the same as a plain start followed by a receive task.' },
    { term: 'Boundary event', text: 'Drawn on the edge of an activity; active only while that activity runs. The path leaving it is the exception flow.' },
  ],
  extra: where('Chapter 3: data (p. 46-54), pools, lanes and message flows (p. 55-71), sub-processes (p. 72-84), message and timer events (p. 85-96), racing events (p. 97-100), exceptions (p. 101-117), all symbols (p. 118-120).'),
  links: [],
}

const discovery: ShortChapter = {
  id: 'ch4',
  num: '4',
  title: 'Process discovery',
  minutes: 6,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>Discovery = gather information and draw the as-is model.</b> Two skills are rarely in one person: the analyst models well but knows little about the process; the domain expert is the other way round.'],
    ['<b>Three difficulties.</b> Knowledge is split among people (check again and again); experts think in single cases (lift it to the process level); they do not know the notation (explain the model in plain words).'],
    ['<b>Ways to gather information:</b> evidence (documents, observation, automated discovery from event logs), interviews and workshops.'],
    ['<b>Model in five steps:</b> borders of the process, activities and events (what), resources and handovers (who), control flow (when and why), then extra elements (data, exceptions).', 'stages'],
    ['<b>Check quality three ways:</b> verification, validation and certification.'],
  ]),
  topics: [
    {
      id: 'methods',
      label: 'Methods',
      title: 'Methods side by side',
      html:
        scores(['Method', 'Good', 'Bad'], [
          ['Document analysis', 'Works without stakeholders', 'Outdated, wrong level of detail, may not exist'],
          ['Observation (active: you take a role; passive: you watch)', 'Rich context', 'People behave differently when watched; few cases; back office hidden'],
          ['Automated discovery from event logs', 'Many cases, objective', 'Depends on data quality'],
          ['Interviews', 'Detailed questions', 'Take experts\' time; several rounds before sign-off'],
          ['Workshops (the analyst facilitates)', 'Different views settled directly', 'Everybody needed at once'],
        ]) + '<p class="note">Evidence is the most objective, interviews and workshops the richest; talking gives feedback at once. An open culture suits workshops; a strict hierarchy needs care so everyone speaks.</p>',
    },
    {
      id: 'quality',
      label: 'Quality',
      title: 'Three kinds of model quality',
      html: split(
        '<p><b>Seven modeling guidelines (7PMG):</b></p>' +
          steps(['Use as few elements as possible.', 'Keep few lines into and out of each element.', 'One start and one end event.', 'Model in matching pairs (every split has a join).', 'Avoid OR gateways.', 'Label activities with verb + object.', 'Split a model with more than 30 elements.']),
        '<!--fig:quality-->',
      ),
    },
  ],
  mix: [
    { a: 'Verification', x: 'A formal check; no reality needed.', b: 'Validation', y: 'Compare with reality, with experts.' },
    { a: 'Validation', x: 'Is it true?', b: 'Certification', y: 'Is it easy to read and maintain?' },
    { a: 'Analyst', x: 'Strong at modeling, weak on the process.', b: 'Domain expert', y: 'Knows the process in detail, weak at modeling.' },
    { a: 'Interview', x: 'One or a few people, several rounds.', b: 'Workshop', y: 'Many people together with a facilitator.' },
    { a: 'Structural correctness', x: 'Elements of allowed types, correctly connected.', b: 'Behavioural correctness', y: 'Every possible run works: no deadlock, no lack of synchronization.' },
  ],
  reminder: '<h3>Method</h3><p>Syntax, truth or readability? <i>A model that leaves out the card check</i> is a semantic problem (validation), even if the drawing is perfect.</p>',
  question: 'A model has an AND split closed by an XOR join. A librarian says: "That is exactly how we work". A manager says: "I cannot read it". <b>Which quality problem is which, and which check finds each?</b>',
  answer: '<ol><li>The gateway pair is a behaviour error (lack of synchronization): <b>syntactic</b> quality, found by <b>verification</b>.</li><li>The librarian speaks about truth: <b>validation</b> (semantic). A model can look true to an expert and still be formally wrong.</li><li>"I cannot read it" is <b>pragmatic</b> quality: <b>certification</b>.</li></ol>',
  also: [{ term: 'Setting before gathering', text: 'Name the process analyst and the domain experts before you start collecting.' }],
  extra: where('Chapter 4: setting and difficulties (p. 5-9), methods (p. 10-19, comparison table on p. 19), modeling method (p. 20-25), quality (p. 26-32), guidelines (p. 33-34).'),
  links: [],
}

const qualitative: ShortChapter = {
  id: 'ch5',
  num: '5',
  title: 'Qualitative analysis',
  minutes: 8,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>Qualitative analysis finds waste and ranks problems:</b> value-added analysis, waste analysis, an issue register, then root-cause analysis. Part of it is judgement.'],
    ['<b>Classify every step.</b> Split tasks into steps (before, during, after). <i>VA</i>: the customer would pay for it. <i>BVA</i>: needed by the business or by law. <i>NVA</i>: neither. Checks are usually BVA.', 'vatree'],
    ['<b>Seven wastes in three families.</b> Move: transportation, motion. Hold: inventory (work in process), waiting. Over-do: defects, over-processing, over-production.'],
    ['<b>An issue register puts numbers on problems:</b> description, data and assumptions, qualitative and quantitative impact.'],
    ['<b>Ask "why" until you reach a cause</b> with a why-why tree (about five times is a guide, not a law) or a cause-effect diagram with six M categories.'],
  ]),
  topics: [
    {
      id: 'wastes',
      label: 'Wastes',
      title: 'One example of each waste',
      html:
        '<p>A <b>waste</b> is work or waiting that adds nothing the customer wants. The seven fall into three families: Move, Hold and Over-do.</p>' +
        scores(['Waste', 'Family', 'In a bike shop or library'], [
          ['Transportation', 'Move', 'A bike is carried to another workshop and back'],
          ['Motion', 'Move', 'A librarian walks to another floor to get each signature'],
          ['Inventory', 'Hold', '40 bikes opened and not finished (work in process)'],
          ['Waiting', 'Hold', 'A repair waits for a manager to say yes'],
          ['Defects', 'Over-do', 'A bike comes back because the brakes were set wrong'],
          ['Over-processing', 'Over-do', 'A full inspection when only a tyre is flat'],
          ['Over-production', 'Over-do', 'Written quotes that mostly never become orders'],
        ]) + '<p class="note">A line in a process model that passes from one lane to another is a handoff: often a place where time is lost.</p>',
    },
    {
      id: 'priorities',
      label: 'Priorities',
      title: 'Pareto and PICK: what first',
      html: split(
        '<p><b>Pareto:</b> sort issues by impact and add them up. Here late repairs and wrong parts give 6,000 of 7,200 a year, 83%, so start there.</p><p><b>PICK chart:</b> payoff against difficulty.</p><!--fig:pick-->',
        '<!--fig:pareto-->',
      ),
    },
    {
      id: 'causes',
      label: 'Causes',
      title: 'From a symptom to a cause',
      html: split(
        '<p><b>The six M</b> of a cause-effect diagram:</p><ul><li><b>Machine</b>: technology.</li><li><b>Method</b>: how the process is designed or done.</li><li><b>Material</b>: input materials or data.</li><li><b>Man</b>: wrong judgement or execution.</li><li><b>Measurement</b>: wrong numbers or calculations.</li><li><b>Milieu</b>: factors outside the process.</li></ul>',
        '<!--fig:why-->',
      ),
    },
  ],
  mix: [
    { a: 'Over-processing', x: 'Extra work inside a case.', b: 'Over-production', y: 'A whole case that brings no value.' },
    { a: 'Inventory', x: 'A pile of unfinished cases.', b: 'Waiting', y: 'Time a case or a worker stands idle.' },
    { a: 'Transportation', x: 'The thing moves (documents, goods).', b: 'Motion', y: 'The worker moves.' },
    { a: 'Issue', x: 'A problem that affects performance.', b: 'Factor', y: 'Something that causes or adds to an issue.' },
    { a: 'Pareto', x: 'One dimension: impact.', b: 'PICK', y: 'Two dimensions: payoff and difficulty.' },
  ],
  reminder: '<h3>Method</h3><p>Yearly impact = volume × issue rate × units per case × unit cost. <i>2,000 orders, 8% late, a 25 euro voucher</i>: 2,000 × 0.08 × 25 = 4,000 a year.</p>',
  question: 'An online shop ships 5,000 orders a year. 6% have a wrong address. Each one costs EUR 9 to send again and 12 minutes of a clerk at EUR 20 an hour. <b>What is the yearly impact?</b>',
  answer: '<ol><li>Cases with the problem: 5,000 × 0.06 = 300 a year.</li><li>Sending again: 300 × 9 = <b>EUR 2,700</b>.</li><li>Clerk time: 300 × 12 = 3,600 min = 60 h, times 20 = <b>EUR 1,200</b>.</li><li>Total: <b>EUR 3,900 a year</b>, plus unhappy customers (qualitative impact).</li></ol>',
  also: [
    { term: 'Work in process (WIP)', text: 'Cases started but not finished.' },
    { term: 'Cutting a BVA step', text: 'First check the business goal or legal rule behind it.' },
  ],
  extra: where('Chapter 5: value-added analysis (p. 7-15), wastes (p. 16-30), issue register (p. 31-34), Pareto and PICK (p. 35-36), causes (p. 37-43), procedure (p. 44).'),
  links: [],
}

const flowAnalysis: ShortChapter = {
  id: 'ch6a',
  num: '6a',
  title: 'Flow analysis',
  minutes: 9,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>Four performance dimensions:</b> time, cost, quality, flexibility. A KPI (key performance indicator) has an objective, a variable with an aggregation, and a target ("80% served within 30 min").'],
    ['<b>Cycle time = processing time + waiting time.</b> Waiting is usually the big part. <i>Cycle time efficiency</i> CTE = PT / CT: near 1 little is gained without changing the process, near 0 there is much waiting to cut.', 'timebar'],
    ['<b>Flow analysis computes the whole from the parts:</b> four block rules, worked from the inside out. The same rules give processing time.'],
    ['<b>Little\'s Law links three numbers:</b> WIP = λ × CT, the average number of cases inside = arrival rate × time each stays. Use one time unit everywhere.'],
    ['<b>Flow analysis has limits:</b> only block shaped models; it ignores how busy people are, so it sees no queues.'],
  ]),
  topics: [
    {
      id: 'blocks',
      label: 'Four rules',
      title: 'The four block rules',
      html:
        '<p><b>CT</b> (cycle time) is the time from the start of a case to its end, waiting included. Each kind of block has its own rule; T is the time of one task, p the probability of a branch.</p>' +
        '<div class="th-grid th-two">' +
        [
          ['Sequence: add', 'block-seq', 'CT = T1 + T2 + ...', '10 + 20 = 30'],
          ['XOR block: weighted average', 'block-xor', 'CT = p1·T1 + p2·T2 + ...', '0.9·20 + 0.1·10 = 19'],
          ['AND block: the slowest branch', 'block-and', 'CT = max(T1, T2, ...)', 'max(20, 10) = 20'],
          ['Rework loop: divide by (1 − r)', 'block-loop', 'CT = T / (1 − r)', '20 / 0.8 = 25'],
        ]
          .map(([t, fig, formula, ex]) => `<div><p><b>${t}</b></p><!--fig:${fig}-->${f(formula)}<p>${ex}</p></div>`)
          .join('') +
        '</div><p class="note">The number in brackets is the time of the task; r is the chance of going back. For a loop around several tasks, add them first, then divide. For <b>cost</b>, add the branches of an AND block (both are paid for).</p>',
    },
    {
      id: 'example',
      label: 'Example',
      title: 'A bike repair, start to end',
      html:
        '<p>Apply the four rules to one process. <b>CT</b> is cycle time (waiting included), <b>PT</b> processing time (only the work), <b>CTE</b> cycle time efficiency = PT / CT.</p><p>A 20% rework loop on "Take the order" (1 day); then in parallel "Order parts" (1.5 days) and "Write the quote" (2 days); then "Repair" (3 days); then 70% "Customer picks up" (1 day) or 30% "Deliver" (2 days).</p>' +
        f('CT = 1/0.8 + max(1.5, 2) + 3 + (0.7·1 + 0.3·2) = <b>7.55 days</b>') +
        '<p>Processing time of the same steps: 1 h; 0.5 h and 1.5 h; 4 h; 0.2 h and 1 h.</p>' +
        f('PT = 1/0.8 + max(0.5, 1.5) + 4 + (0.7·0.2 + 0.3·1) = <b>7.19 h</b>') +
        '<p>With 8 hour days CT = 7.55 × 8 = 60.4 h, so <b>CTE = 7.19 / 60.4 = 11.9%</b>: almost all of the time is waiting.</p>',
    },
    {
      id: 'little',
      label: 'Little\'s Law',
      title: 'Little\'s Law',
      html:
        '<p><b>WIP</b> (work in process) is the number of cases started but not finished, <b>CT</b> the cycle time of a case. Little’s Law ties both to how often new cases arrive.</p>' +
        f('WIP = λ × CT &nbsp;&nbsp; CT = WIP / λ &nbsp;&nbsp; λ = WIP / CT') +
        '<p>λ (lambda) = new cases per time unit. A café serves 240 people in a 4 hour peak and 15 are inside on average: λ = 60 an hour, CT = 15 / 60 = 0.25 h = <b>15 minutes</b>.</p><p>If the room is full (WIP cannot grow) and more people will come, the only lever is a <b>shorter CT</b>: serve faster.</p>',
    },
    {
      id: 'measures',
      label: 'Measures',
      title: 'Cost, resources, quality, flexibility',
      html:
        '<p><b>Cost per case</b> = processing cost (the work that adds value) + cost of waste; it includes material and resource costs.</p><p><b>Resource utilization</b> = time spent on process work / time available (60% means idle 40%). Above about 90% waiting grows very fast.</p><p><b>Quality:</b> defect rate, on-time delivery rate, variation of cycle time, customer feedback score. <b>Flexibility:</b> the ability to react to change, at run time and when the process is rebuilt. Reference frameworks offer ready measures: SCOR (supply chains), APQC, ITIL (IT services).</p>',
    },
  ],
  mix: [
    { a: 'CT', x: 'Start to end of a case, waiting included.', b: 'PT', y: 'Only the time somebody works on the case.' },
    { a: 'AND', x: 'Time: the longest branch.', b: 'XOR', y: 'Time: the probability weighted sum.' },
    { a: 'λ', x: 'Arrivals per time unit (20 an hour).', b: '1/λ', y: 'Time between arrivals (3 minutes).' },
    { a: 'CTE', x: 'PT ÷ CT, for a case.', b: 'Utilization', y: 'Busy time ÷ available time, for a resource.' },
  ],
  reminder: '<h3>Formulas</h3><p>Loop T/(1 − r); AND max; XOR Σ p·T; CTE = PT/CT; WIP = λ·CT. <i>A 15 minute check that fails 25% of the time takes 15/0.75 = 20 minutes.</i></p>',
  question: 'A gym, hours, open around the clock. "Check the form" has a 20% chance to go back (CT 2 h, PT 0.4 h). Then in parallel "Health check" (CT 6 h, PT 0.5 h) and "Payment setup" (CT 10 h, PT 1.5 h). Then 60% "Give a full card" (CT 3 h, PT 0.5 h), 40% "Give a trial card" (CT 1 h, PT 0.25 h). <b>(a)</b> CT, PT and CTE? <b>(b)</b> 5 applications arrive per hour: how many are in process?',
  answer: '<ol><li>Loop: CT 2/0.8 = 2.5; PT 0.4/0.8 = 0.5.</li><li>AND: CT max(6, 10) = 10; PT max(0.5, 1.5) = 1.5.</li><li>XOR: CT 0.6·3 + 0.4·1 = 2.2; PT 0.6·0.5 + 0.4·0.25 = 0.4.</li><li><b>CT = 14.7 h, PT = 2.4 h</b>.</li><li><b>CTE = 2.4 / 14.7 = 16.3%</b>.</li><li><b>WIP = 5 × 14.7 = 73.5 applications</b>.</li></ol>',
  also: [
    { term: 'When flow analysis is not enough', text: 'Use queueing analysis or simulation: they see waiting for busy resources.' },
    { term: 'Very high rework', text: 'As r gets near 100% the time grows without limit: with r = 99% a 20 minute task takes 2,000.' },
  ],
  extra: where('Chapter 6: measures and KPIs (p. 4-19), flow analysis rules (p. 20-27), cycle time efficiency (p. 28-31), Little\'s Law (p. 32-33), limits (p. 34-37).'),
  links: [],
}

const queues: ShortChapter = {
  id: 'ch6b',
  num: '6b',
  title: 'Queues and simulation',
  minutes: 11,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>Queues come from variability.</b> If arrivals and service were perfectly regular there would be no wait. They come in bursts, so the busier the server, the longer the queue.', 'queue'],
    ['<b>Poisson arrivals:</b> independent arrivals give exponential gaps, P(next arrival within t) = 1 − e^(−λt). Short gaps are the most common.'],
    ['<b>M/M/1 and M/M/c:</b> one queue, exponential arrivals and service, first come first served, one server or c identical ones. Valid only if ρ < 1.'],
    ['<b>Simulation handles the rest:</b> it runs many imaginary cases through the whole model and measures waiting and utilization.'],
  ]),
  topics: [
    {
      id: 'formulas',
      label: 'Queue formulas',
      title: 'M/M/1 and M/M/c',
      html:
        '<p><b>M/M/1</b>: cases arrive at random (Poisson), service times are exponential, one server. <b>M/M/c</b>: the same with c servers and one queue.</p><p><b>λ</b> arrivals per time unit, <b>μ</b> cases one server finishes per time unit (1 / service time), <b>c</b> servers, <b>ρ</b> = λ/(c·μ) the share of time servers are busy.</p>' +
        '<p><b>M/M/1</b> with λ = 4 and μ = 5 an hour:</p>' +
        data(['Symbol', 'Meaning', 'Formula', 'Value'], [
          ['ρ', 'utilization', 'λ/μ', '80%'],
          ['L', 'cases in the system (WIP)', 'ρ/(1−ρ)', '4.0'],
          ['Lq', 'cases in the queue', 'ρ²/(1−ρ) = L−ρ', '3.2'],
          ['W', 'time in the system', '1/(μ−λ) = L/λ', '1 h'],
          ['Wq', 'time in the queue', 'λ/(μ(μ−λ)) = Lq/λ', '48 min'],
        ]) +
        '<p><b>M/M/c</b>, with a = λ/μ:</p>' +
        f('ρ = λ/(c·μ) &nbsp; P0 = 1 / [ Σ(n=0..c−1) aⁿ/n! + (aᶜ/c!) · 1/(1−ρ) ]') +
        f('Lq = aᶜ·ρ / (c!·(1−ρ)²) · P0 &nbsp; Wq = Lq/λ &nbsp; W = Wq + 1/μ &nbsp; L = λ·W') +
        '<p>λ = 3, μ = 3, c = 2: a = 1, ρ = 0.5, P0 = 1/3, Lq = 1/3, Wq = 6.7 min, W = 26.7 min, L = 4/3. P0 is the chance that the system is empty; for c = 2 only, P0 = (1−ρ)/(1+ρ).</p>',
    },
    {
      id: 'load',
      label: 'High load',
      title: 'Why a busy resource hurts',
      html: split(
        '<p>For M/M/1 the wait in the queue is ρ/(1−ρ) service times. Utilization close to 100% cannot be held.</p><p><b>Twice the servers is not twice μ:</b> M/M/2 and M/M/1 with a server twice as fast give different numbers.</p><p>Comparing options: cost = added resource cost + money lost if the target is missed. Say both the time result and the money result.</p><p>Queue models cover one activity and one group of resources, only waiting and cycle time. For a whole process use simulation.</p>',
        '<!--fig:curve-->',
      ),
    },
    {
      id: 'simulation',
      label: 'Simulation',
      title: 'Simulation: what you give it and what to watch',
      html:
        '<p>Stages: model the process, define a scenario, run, analyze, repeat with other scenarios (what-if).</p>' +
        scores(['Needed', 'What'], [
          ['Processing times', 'per task: fixed or a distribution'],
          ['Branch probabilities', 'for each gateway path, from interviews, observation or logs'],
          ['Arrivals', 'mean time between cases (1/λ), usually exponential; calendar; period or number of cases'],
          ['Resource pools', 'size, cost per time unit, calendar (a "pool" here is usually a BPMN lane)'],
          ['Assignment', 'which pool does which task'],
        ]) +
        '<p>Distributions: <b>fixed</b> for almost no variation (rare, mostly systems), <b>normal</b> (cut off at a minimum and maximum) for repetitive tasks, <b>exponential</b> for tasks that need analysis or decisions.</p><p><b>Limits:</b> results differ between runs (run long, several times, use intervals); bad input data (check the as-is simulation against reality); simplifications (nobody works around rules, no multitasking or batching, every day the same).</p>',
    },
    {
      id: 'all',
      label: 'All formulas',
      title: 'Chapter 6 on one page',
      html:
        '<p>λ arrivals and μ cases one server finishes per time unit, c servers, ρ utilization; CT cycle time, PT processing time, WIP cases inside; L and W the number and time in the system, Lq and Wq in the queue.</p>' +
        scores(['Name', 'Formula'], [
          ['Sequence / XOR', 'T1 + T2 + ... / p1·T1 + p2·T2 + ...'],
          ['AND / rework loop', 'max(T1, T2, ...), add for cost / T / (1 − r)'],
          ['Cycle time efficiency', 'CTE = PT / CT'],
          ['Little\'s Law', 'WIP = λ·CT'],
          ['Utilization', 'busy time / available time'],
          ['Poisson', 'P(arrival within t) = 1 − e^(−λt)'],
          ['M/M/1', 'ρ=λ/μ; L=ρ/(1−ρ); Lq=ρ²/(1−ρ); W=1/(μ−λ); Wq=λ/(μ(μ−λ))'],
          ['M/M/c', 'ρ=λ/(cμ); P0 as above; Lq=aᶜρ/(c!(1−ρ)²)·P0; Wq=Lq/λ; W=Wq+1/μ; L=λW'],
        ]) +
        '<p><b>Before you answer:</b> one time unit everywhere (a working day is often 8 h); "takes 5 minutes" means μ = 12 an hour; check ρ < 1 first; state the unit and what the number means.</p>',
    },
  ],
  mix: [
    { a: 'λ', x: 'Demand: arrivals per hour.', b: 'μ', y: 'Capacity: cases one server finishes per hour.' },
    { a: 'Lq, Wq', x: 'Only the waiting part.', b: 'L, W', y: 'Waiting plus being served.' },
    { a: 'M/M/1', x: 'One server.', b: 'M/M/c', y: 'c servers, one shared queue.' },
    { a: 'Flow analysis', x: 'Averages over a whole model, no waiting for busy people.', b: 'Queueing and simulation', y: 'Waiting; queues for one activity, simulation for the whole process.' },
  ],
  reminder: '<h3>Formulas</h3><p>M/M/1 as in the table. For c = 2: P0 = (1−ρ)/(1+ρ), Lq = a²ρ/(2(1−ρ)²)·P0. <i>λ = 4, μ = 5: ρ = 0.8, L = 4, Lq = 3.2, W = 1 h, Wq = 48 min.</i></p>',
  question: 'A repair desk gets <b>8 customers an hour</b>; one clerk needs 6 minutes each on average, both random (M/M/1). <b>(a)</b> ρ, L, Lq, W, Wq? <b>(b)</b> With two clerks (M/M/2), how long is the wait in the queue? <b>(c)</b> Elsewhere λ = 12 an hour: what is the chance the next customer comes within 5 minutes?',
  answer: '<ol><li>μ = 60/6 = 10 an hour; ρ = 8/10 = <b>0.8</b>, so it is stable.</li><li>L = 0.8/0.2 = <b>4</b>; Lq = 0.64/0.2 = <b>3.2</b>.</li><li>W = 1/(10−8) h = <b>30 min</b>; Wq = 3.2/8 h = <b>24 min</b>.</li><li>Two clerks: ρ = 8/20 = 0.4, a = 0.8, P0 = 0.6/1.4 = 0.4286, Lq = 0.152, Wq = Lq/8 h = <b>1.1 min</b>.</li><li>t = 5 min = 1/12 h: 1 − e^(−12/12) = 1 − e^(−1) = <b>63.2%</b>.</li></ol>',
  also: [{ term: 'Server', text: 'One resource that serves one case at a time (a clerk, or a team acting as one).' }],
  extra: where('Chapter 6: queues and Poisson (p. 38-46), M/M/1 and M/M/c (p. 47-54), limits (p. 55), simulation (p. 56-87).'),
  links: [],
}

const HEURISTICS = scores(['Heuristic (level)', 'What changes', 'Better', 'Worse', 'Example'], [
  ['1 Task elimination (task)', 'Drop steps that add no value; fewer manual checks', 'Time', 'Quality (cost can go either way)', 'A café stops checking receipts on tiny loyalty orders'],
  ['2a Task composition (task)', 'Merge small tasks into one', 'Time, flexibility', 'None clear (cost either way)', 'One clerk checks the flat tyre and opens the job'],
  ['2b Task decomposition (task)', 'Split a heavy task into specialist steps', 'None clear (cost either way)', 'Time, flexibility', 'A bakery splits a wedding cake into design, bake, decorate'],
  ['3a Triage: specialization (task)', 'One task becomes several, one per case type', 'Time', 'Flexibility (cost either way)', 'A gym splits "check in" into members and guests'],
  ['3b Triage: generalization (task)', 'Several alternative tasks become one', 'Flexibility', 'Time (cost either way)', 'A hotel merges towel and soap requests into "room request"'],
  ['4 Re-sequencing (flow)', 'Checks that reject the most cases go early, costly work later', 'Time, cost', 'None', 'Check the rare part exists before writing a quote'],
  ['5 Parallelism (flow)', 'Independent tasks at the same time', 'Time', 'None clear (cost either way)', 'Drinks are made while the meal cooks'],
  ['6a Process specialization (process)', 'Split a whole process by customer, place or season', 'None clear (cost, quality either way)', 'Flexibility', 'A library lends rare books by a separate process'],
  ['6b Process standardization (process)', 'Merge two processes and pool the staff', 'Flexibility', 'None clear (cost, quality either way)', 'Two merged shops adopt one refund process'],
  ['7 Resource optimization (process)', 'Pool similar staff; chain or batch similar work', 'Time, cost', 'None clear (flexibility either way)', 'A post office with one shared queue'],
  ['8 Communication optimization (process)', 'Fewer, better messages; the right channel and time', 'Time', 'Flexibility (cost, quality either way)', 'A clinic sends one checklist so every form comes at visit one'],
  ['9 Automation (process)', 'Self-service, data sharing, tracking, rules, BPM systems', 'Time', 'Flexibility (cost, quality either way)', 'Self-checkout in a library'],
])

const redesign: ShortChapter = {
  id: 'ch7',
  num: '7',
  title: 'Process redesign',
  minutes: 9,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>Processes drift as the world changes.</b> Redesign is a planned change of tasks, order, roles, data, technology or customer contact. The <i>as-is</i> model describes today, the <i>to-be</i> model what it should be.'],
    ['<b>Every change trades off four goals</b> (the Devil\'s Quadrangle): time, cost, quality and flexibility. Improving one often hurts another.', 'quadrangle'],
    ['<b>Step by step, or start fresh.</b> <i>Transactional</i> redesign improves the current process with <i>heuristics</i> (rules of thumb). <i>Transformational</i> redesign questions the basic rules (reengineering). A third way starts from a reference model.'],
    ['<b>Heuristic redesign runs in three stages:</b> initiate (understand the as-is and set goals), design (apply heuristics), evaluate (test the options), and again.'],
    ['<b>Heuristics act on three levels:</b> task (1 to 3), flow (4 and 5: order and parallel work), process (6 to 9: structure, staff, messages, IT).'],
    ['<b>Choose before you build:</b> a PICK chart puts each idea by payoff and difficulty into Possible, Implement, Challenge or Kill (chapter 5).'],
  ]),
  topics: [
    {
      id: 'choose',
      label: 'Choose a rule',
      title: 'From a problem in a case to a heuristic',
      html:
        '<p>A <b>heuristic</b> is a ready rule for improving a process. The <b>Quadrangle</b> is the check: time, cost, quality and flexibility, where a gain in one often costs another.</p>' +
        howto(
          'Find the waste or bottleneck first, then pick the heuristic and check what it costs you on the Quadrangle.',
          steps([
            'List the as-is steps and the problems: non value adding steps, handoffs, rework, long waits, work wasted on rejected cases.',
            'Ask "why" until you reach the cause, not the symptom.',
            'Match: a useless or rare check → <b>1</b>; many handoffs between small tasks → <b>2a</b>; one huge task for one generalist → <b>2b</b> (time and flexibility get worse); easy and hard cases in one task → <b>3a</b>; near identical tasks → <b>3b</b>; a costly step before a check that rejects → <b>4</b>; independent steps in a queue → <b>5</b>; very different customers in one process → <b>6a</b>; duplicate processes → <b>6b</b>; one group overloaded, another idle → <b>7</b>; messages back and forth, missing papers → <b>8</b>; typing and paper → <b>9</b> (but do not automate a broken flow).',
            'Ask what gets worse, then put the idea on a PICK chart.',
          ]),
        ),
    },
    { id: 'heuristics', label: 'All heuristics', title: 'The nine heuristics (twelve rows)', html: '<p>Read a row: the change, then what usually gets better and what gets worse. The level says whether it changes one task, the flow between tasks or the whole process.</p>' + HEURISTICS + '<p class="note">"Either way" means the effect depends on the case. The effects follow the course\'s summary table.</p>' },
    {
      id: 'beforeafter',
      label: 'Before and after',
      title: 'A bike shop quote',
      html: split(
        '<p>Three small changes: the customer gives everything in one form (<b>8</b> complete kit, <b>9</b> self-service), parts are checked before any work (<b>4</b> re-sequencing), and writing and sending become one step (<b>2a</b> composition).</p><p class="note">The <i>complete kit</i> idea: do not start until all you need is there.</p>',
        '<!--fig:redesign-->',
      ),
    },
    {
      id: 'reengineering',
      label: 'Reengineering',
      title: 'Hammer\'s seven principles',
      html:
        '<p>Hammer\'s 1990 article says: do not automate old ways, redesign radically. The principles, in short:</p>' +
        steps(['Organize around outcomes, not tasks.', 'Let those who use the result do the process.', 'Put information processing into the work that produces the information.', 'Treat scattered resources as if they were central.', 'Link parallel activities while they run, not only their results.', 'Decide where the work is done, and build control into the process.', 'Capture information once, at its source.']) +
        '<p>His examples are Ford\'s accounts payable and an insurer where one case manager handles a whole application. He says it needs strong leadership from the top.</p>',
    },
  ],
  mix: [
    { a: 'Composition (2a)', x: 'Glues steps done one after another: A then B becomes AB.', b: 'Generalization (3b)', y: 'Merges alternative versions: A1 or A2 becomes A.' },
    { a: 'Decomposition (2b)', x: 'Cuts one task into steps done in order: AB becomes A then B.', b: 'Specialization (3a)', y: 'Makes alternative branches: A becomes A1 or A2.' },
    { a: 'Triage (3a)', x: 'Changes one task inside a process.', b: 'Process specialization (6a)', y: 'Splits the whole process, with its own resources.' },
    { a: 'Transactional', x: 'Fixes the current process bit by bit; lower risk.', b: 'Transformational', y: 'Questions the core rules and rebuilds.' },
    { a: 'Chaining', x: 'One similar case right after another, to save set-up.', b: 'Batching', y: 'Collect similar cases and process them together.' },
  ],
  reminder: '<h3>Method</h3><p>Name the waste, then the heuristic, then the price. <i>Shelves checked before every loan, even when the card is blocked</i>: check the card first (4): time and cost improve.</p>',
  question: 'A bike shop: mechanics answer the phone all day, inspect every bike before checking if parts are in stock, and e-mail to ask for the frame size. Flat tyres wait in the same queue as full rebuilds. <b>Suggest three changes and name the heuristic for each.</b>',
  answer: '<ol><li>An online booking form that asks for the bike, problem and budget: <b>8</b> (complete kit, front-loaded) and <b>9</b> (self-service).</li><li>Check parts before the inspection: <b>4</b> re-sequencing. Time and cost improve.</li><li>A fast lane for flat tyres: <b>3a</b> triage if only the repair task splits, <b>6a</b> if the whole process and staff split.</li></ol>',
  also: [
    { term: 'Is it redesign?', text: 'A marketing campaign is not: nothing in the process changes. A new role, a new order of steps or a new channel is.' },
    { term: 'Why services change more easily', text: 'Manufacturing is tied by the product, inventory, the order of work and transport.' },
    { term: 'Synchronous and asynchronous', text: 'Live talk suits minor questions; messages suit notices, big issues and asking for more information.' },
    { term: 'Handoff, context switch', text: 'Passing a case to another role; the slowdown when a person jumps between cases.' },
  ],
  extra: where('Chapter 7: concepts (p. 4-14), heuristics (p. 14-43), a worked case and PICK (p. 44-55). Hammer, "Reengineering Work: Don\'t Automate, Obliterate", Harvard Business Review, 1990.'),
  links: [],
}

const mining: ShortChapter = {
  id: 'ch8',
  num: '8',
  title: 'Process mining',
  minutes: 9,
  ideasLabel: 'Main ideas',
  ideas: ideas([
    ['<b>Process mining joins data science and process science.</b> It reads the event data already saved in IT systems to see how work really runs, not how people think it runs.'],
    ['<b>An event log</b> needs three things per event: a <i>case ID</i>, an <i>activity</i> and a <i>timestamp</i>. Extra attributes (cost, supplier) are optional.'],
    ['<b>Three techniques.</b> <i>Discovery</i> builds a model from the log alone. <i>Conformance</i> compares a model with the log. <i>Enhancement</i> repairs or extends the model with the log.', 'techniques'],
    ['<b>Petri nets</b> describe flow formally: places (states), transitions (activities) and tokens that move when a transition fires. Where the tokens are is the <i>marking</i>.', 'petri'],
    ['<b>The α-algorithm</b> looks for ordering patterns between activities in the log (such as a causal link: a is followed by b, never b by a) and builds a workflow net from them.'],
    ['<b>Two kinds of questions.</b> <i>Performance</i>: why are cases late, where is the bottleneck, who is overloaded? <i>Conformance</i>: which rules are broken, which steps are skipped, by whom?'],
    ['<b>Variants show the gap.</b> Events of one case in time order form a <i>trace</i>; each different path is a <i>variant</i>; the most frequent is the <i>happy path</i>.'],
  ]),
  topics: [
    {
      id: 'log',
      label: 'Event log',
      title: 'From a log to variants',
      html:
        data(['Case ID', 'Activity', 'Timestamp', 'Resource', 'Cost'], [['10', 'Reserve', '3 May 09:00', 'Website', '0'], ['10', 'Pick up', '3 May 10:15', 'Ana', '2'], ['10', 'Return', '3 May 15:00', 'Ben', '1'], ['11', 'Reserve', '3 May 09:10', 'Website', '0'], ['11', 'Pick up', '3 May 10:20', 'Ana', '2'], ['11', 'Remind', '4 May 14:00', 'System', '0'], ['11', 'Return', '4 May 16:30', 'Ben', '1']]) +
        '<p>Case ID, activity and timestamp are required; resource and cost are optional. One row is an <b>event</b>, one run of the process is an <b>instance</b> (case), and its events in time order are its <b>trace</b>.</p>' +
        '<p>Group by case, sort by time: <b>Reserve → Pick up → Return</b> (case 10) and <b>Reserve → Pick up → Remind → Return</b> (case 11): two variants. Then count how many cases follow each variant.</p><p class="note">The log is assumed to cover one process, every event belongs to one case and one activity, and the events of a case can be ordered.</p>',
    },
    {
      id: 'relations',
      label: 'Relations',
      title: 'Four ordering relations',
      html:
        '<p>First note every pair that <b>follows directly</b>: <i>x &gt; y</i> means y comes right after x at least once in the log. Then each pair of activities has exactly one relation:</p>' +
        data(['Sign', 'Name', 'When', 'In the Petri net'], [
          ['x → y', 'causality', 'x > y, never y > x', 'a place from x to y'],
          ['x ← y', 'reverse causality', 'y > x, never x > y', 'a place from y to x'],
          ['x || y', 'parallel', 'both x > y and y > x', 'no place between them'],
          ['x # y', 'no direct relation', 'neither follows the other', 'no place between them'],
        ]) +
        steps([
          '<b>Sequence</b>: a → b gives one place between a and b.',
          '<b>XOR split</b>: a → b, a → c and b # c give <b>one shared place</b> after a: only one of b, c runs.',
          '<b>XOR join</b>: a → c, b → c and a # b give one shared place before c.',
          '<b>AND split</b>: a → b, a → c and b || c give <b>two places</b> after a: both run.',
          '<b>AND join</b>: a → c, b → c and a || b give two places before c: c waits for both.',
        ]),
    },
    {
      id: 'footprint',
      label: 'Footprint',
      title: 'From four traces to a net',
      html:
        '<p>An online shop: <b>a</b> receive order, <b>b</b> check stock, <b>c</b> verify card, <b>d</b> confirm order, <b>e</b> ship parcel, <b>f</b> hold for pickup. The log has four traces:</p>' +
        '<p class="th-formula" data-traces="1">abcde · acbde · abcdf · acbdf</p>' +
        '<p>The <b>footprint matrix</b> holds the relation of the row activity to the column activity:</p>' +
        data(['', 'a', 'b', 'c', 'd', 'e', 'f'], [
          ['a', '#', '→', '→', '#', '#', '#'],
          ['b', '←', '#', '||', '→', '#', '#'],
          ['c', '←', '||', '#', '→', '#', '#'],
          ['d', '#', '←', '←', '#', '→', '→'],
          ['e', '#', '#', '#', '←', '#', '#'],
          ['f', '#', '#', '#', '←', '#', '#'],
        ]) +
        '<p>Read it: b || c after a is an <b>AND split</b>, and before d an <b>AND join</b>. e # f after d is an <b>XOR split</b>.</p><!--fig:footnet-->' +
        '<p class="note">Check the table: → in one cell means ← in the mirror cell, || and # mirror themselves, and x # x unless x repeats right after itself.</p>',
    },
    {
      id: 'petri',
      label: 'Petri nets',
      title: 'Parts and the firing rule',
      html:
        data(['Part', 'Drawn as', 'Meaning'], [['Place', 'circle', 'a state or condition'], ['Transition', 'square', 'an activity'], ['Arc', 'arrow', 'place to transition or back, never two of a kind'], ['Token', 'black dot', 'where a case is now; all tokens together are the marking']]) +
        '<!--fig:petri-->' +
        steps(['A transition is <b>enabled</b> when <b>every</b> input place holds a token.', 'When it <b>fires</b>, it takes one token from each input place and puts one in each output place.', 'A <i>transition</i> with several outputs is an AND split; with several inputs an AND join.', 'A <i>place</i> with several outputs is an XOR split; with several inputs an XOR join.']),
    },
    {
      id: 'howto',
      label: 'How to',
      title: 'Discover a model, check a log',
      html:
        '<div class="th-grid th-two"><div><p><b>Discovery</b></p>' +
        steps(['Check the log has case ID, activity and time.', 'Group by case and sort by time: traces.', 'Count the variants; find the happy path.', 'Find ordering patterns between activities (α-algorithm, footprint matrix).', 'Draw the Petri net, or explore the paths by frequency in a tool.']) +
        '</div><div><p><b>Conformance</b></p>' +
        steps(['Take the model and the log of the same process.', 'Compare every trace with the model.', 'Flag deviations: skipped, extra or wrongly ordered steps.', 'Count how often and how bad; fix the practice or repair the model.']) +
        '</div></div><!--fig:conformance-->',
    },
    {
      id: 'project',
      label: 'In a project',
      title: 'A process mining project, and why bother',
      html:
        '<p>Set the goal and process, find the data sources (ERP, enterprise resource planning, and CRM, customer relationship management, systems), extract and model the data, analyze with KPIs (key performance indicators), look for root causes, decide on actions and keep monitoring.</p><p>It works on top of existing systems, is faster and more objective than workshops, and can watch a process continuously.</p>',
    },
    {
      id: 'quality',
      label: 'Data quality',
      title: 'When the log and reality differ',
      html:
        '<p><b>Missing in log</b>: it happened but was not recorded. <b>Missing in reality</b>: it is in the log but never happened. Each can hit a case, an activity instance or an event.</p>' +
        data(['Level', 'Missing in log', 'Missing in reality'], [
          ['Case', 'a real order was never logged', 'a typo in the order number creates an order that does not exist'],
          ['Activity instance', 'start and end are stored, but nothing links them as one run', 'a step is logged that was never performed'],
          ['Event', 'staff forgot to record one test', 'someone records a check to look compliant'],
        ]),
    },
  ],
  mix: [
    { a: 'Discovery', x: 'Needs only the log; makes a new model.', b: 'Conformance', y: 'Needs model and log; finds the differences.' },
    { a: 'Repair', x: 'Fixes the flow of the model to match reality.', b: 'Extension', y: 'Adds a layer, for example waiting times.' },
    { a: 'Trace', x: 'The ordered path of one case.', b: 'Variant', y: 'A distinct path that many cases may share.' },
    { a: 'Happy path', x: 'The most common real variant.', b: 'Idealized process', y: 'The clean model people wish for.' },
    { a: 'Place', x: 'Holds tokens: a state.', b: 'Transition', y: 'An activity: moves tokens.' },
  ],
  reminder: '<h3>Method</h3><p>Traces first (group by case, sort by time), then variants, then compare with the rule. <i>A log with no "Check card" before "Pick up" breaks a rule that requires it.</i></p>',
  question:
    '<p>A library log of loans from other libraries. Case 1: Request, Check shelf, Ship. Case 2: Request, Check shelf, Order copy, Ship. Case 3: Request, Check shelf, Ship.</p><p><b>(a)</b> Variants and the happy path? <b>(b)</b> The rule says "Approve fee" follows every request. Which technique finds the problem, and what does it find?</p>',
  answer: '<ol><li>Variant A: Request → Check shelf → Ship (cases 1 and 3). Variant B: with "Order copy" (case 2). A is the happy path.</li><li><b>Conformance checking</b>: all 3 cases skip "Approve fee". Then decide whether staff broke the rule or the model is out of date (then repair it).</li></ol>',
  also: [
    { term: 'Deviation', text: 'A place where the log does not match the model.' },
    { term: 'A-priori model', text: 'A model that exists before the mining. Discovery needs none.' },
  ],
  extra: where('Chapter 8: definitions (p. 3-9), event log (p. 10-16), techniques (p. 19-22), Petri nets and α-algorithm (p. 23-29), variants (p. 30-37), project and value (p. 38-42).'),
  links: [],
}

export const CHAPTERS: ShortChapter[] = [intro, identification, flowChapter, events, discovery, qualitative, flowAnalysis, queues, redesign, mining]
