// "DG: Theory in short" (`#course=dg&theory=<chapter>&tab=<tab>`, src/ui/CourseTheory.tsx): one chapter per session of a Data
// Governance course plus the "Exam sprint" page, on the screen shared with the other courses (src/core/dmShort.ts). Unofficial,
// in our own words with our own examples (invented organisations): no course cases, exercises or slide text, and "where to
// read" names a session and pages, never a file. Keep `id` (ch1 to ch6, the mock exam links to them) and `links`.
// Figures: figures/<name>.svg, placed with `<!--fig:name-->`, drawn by scripts/dg-short-figures.py (never edit the SVGs).
import { DG_CHAPTER_TITLES } from '../../core/dgExam'
import type { ShortChapter, ShortTopic } from '../../core/dmShort'
import { pickOfTask, type PickTask } from '../../core/shortPick'
import tryIt from './tryit.json'

/** a table that turns into cards on a phone; cells are our own HTML */
const scores = (head: string[], rows: string[][]) =>
  `<table class="th-scores"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${first}</th>${rest.map((c, i) => `<td data-h="${head[i + 1]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
/** the main ideas, each with its picture beside it (under it on a phone) */
const ideas = (why: string, list: [string, string?][]) =>
  `<p class="th-why"><b>Why it matters.</b> ${why}</p><ol class="ideas ideas-fig">${list.map(([t, f]) => `<li><div class="th-idea"><div>${t}</div>${f ? `<!--fig:${f}-->` : ''}</div></li>`).join('')}</ol>`
/** text on the left, a picture or a card on the right */
const split = (a: string, b: string) => `<div class="th-split"><div>${a}</div>${b}</div>`
const steps = (list: string[]) => `<ol class="th-steps">${list.map((s) => `<li>${s}</li>`).join('')}</ol>`
const card = (title: string, body: string) => `<div class="th-remind dg-card"><h3>${title}</h3>${body}</div>`
const list = (items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`

/** the technique: the sentence first, then the steps, with a reminder card beside them */
const howto = (sentence: string, how: string[], beside: string): ShortTopic => ({
  id: 'howto',
  label: 'How to',
  title: 'How to answer a scenario',
  html: split(`<p><b>${sentence}</b></p>${steps(how)}`, beside),
})

const BLOCKS = ['Foundations', 'From data to value', 'Governing information and technology', 'COBIT 2019 and APO14 Managed Data', 'From COBIT to DMM, maturity', 'DMM deep dive: Data Governance domain']
/** where to look on the printed summary page allowed in the exam */
const onepager = (n: number, look: string, also: string): ShortTopic => ({
  id: 'onepager',
  label: 'One-pager',
  title: 'Where to look during the exam',
  html: split(
    `<p>The course one-pager (the two-page summary) may be printed and used in the exam. For this chapter open <b>page 1, block ${n}: ${BLOCKS[n - 1]}</b>.</p><p>${look}</p><p class="note">${also}</p>`,
    `<ol class="dg-blocks" aria-label="Blocks of the one-pager">${BLOCKS.map((b, i) => `<li${i === n - 1 ? ' aria-current="true"' : ''}><span>${i + 1}</span>${b}</li>`).join('')}</ol>`,
  ),
})

/** Try it: the situation, the same four questions every time, and the answers behind a button */
const task = (situation: string) =>
  `<p>${situation}</p><ol class="th-steps"><li>What is the actual problem?</li><li>Which concept helps?</li><li>What evidence supports the conclusion?</li><li>What would you decide, and why?</li></ol>`
const answers = (problem: string, concept: string, evidence: string, decision: string) =>
  `<ol><li><b>The actual problem:</b> ${problem}</li><li><b>The concept:</b> ${concept}</li><li><b>The evidence:</b> ${evidence}</li><li><b>The decision:</b> ${decision}</li></ol>`

const where = (text: string) => `<p class="note"><b>Where to read in the course:</b> ${text}</p>`
const TASKS = (n: number): PickTask[] => tryIt.tasks.filter((t) => t.chapter === n)
/** "Need a reminder?" beside Try it: every concept of the chapter in a few words, the answers and the rest alike */
const CONCEPTS: [string, string][][] = [
  [['Governance', 'evaluates, directs and monitors: are we doing the right things?'], ['Management', 'plans, builds, runs and monitors: are things done right?'], ['Operations', 'the daily work: is it done efficiently?'], ['Complicated problem', 'known steps and an end; money, tools or staff can finish it'], ['Complex problem', 'people with competing needs and no finish line'], ['The T and the I in IT', 'technology gets most of the attention, information little'], ['Data lineage', 'the path of data from its source to a report'], ['Metadata', 'information that describes data'], ['Auditor', 'checks past evidence and gives independent proof'], ['Advisor', 'helps leaders decide now and makes the trade-offs clear'], ['Consultant', 'proposes a future state and a roadmap']],
  [['Data', 'raw records'], ['Information', 'data with context and meaning'], ['Knowledge', 'insight drawn from information'], ['Decision', 'someone who owns it chooses what to do'], ['Value', 'benefits, risk and resources weighed together'], ['Silos', 'parts of the organisation that do not share data'], ['Shadow IT', 'tools a department buys on its own, outside the standards'], ['Unclear ownership', 'nobody is named for a shared data asset'], ['Unseen value', 'nobody can say what the work is worth, so it gets no budget'], ['Regulatory pressure', 'a law or an audit that forces action'], ['Outsourcing', 'a vendor runs tools or data pipelines for you'], ['Pilot', 'a small trial before scaling']],
  [['Nested scopes', 'data governance inside the governance of I&amp;T, inside corporate governance, inside the ecosystem'], ['Responsible', 'does the work'], ['Accountable', 'signs off and answers for the outcome'], ['Consulted', 'asked before'], ['Informed', 'told after'], ['Data owner', 'a business leader for a set of data'], ['Data steward', 'looks after terms and quality day to day'], ['DPO', 'data protection officer, advises on privacy'], ['CIO', 'chief information officer, head of IT'], ['Centralised', 'headquarters decides'], ['Federated', 'common rules from the centre, local decisions inside them'], ['Decentralised', 'each unit decides alone'], ['Principle', 'a rule about decisions that can be tested'], ['Slogan', 'a wish nobody can test'], ['Assessment', 'as-is, to-be, then the gap']],
  [['Goals cascade', 'from what stakeholders need, through goals, down to objectives'], ['Governance and management', 'the board steers; management plans, builds, runs and checks'], ['EDM', 'Evaluate, Direct, Monitor'], ['APO', 'Align, Plan, Organise'], ['BAI', 'Build, Acquire, Implement'], ['DSS', 'Deliver, Service, Support'], ['MEA', 'Monitor, Evaluate, Assess'], ['Components', 'processes, structures, policies, information, people, culture, services and tools'], ['Design factors', 'size, sector, risk and regulation shape the priorities'], ['Profiling', 'scanning data for oddities'], ['Assessment', 'scoring data against targets'], ['Cleansing', 'fixing the errors'], ['Evidence', 'what shows a rule is approved, used and reviewed']],
  [['COBIT', 'says why and what must exist'], ['DMM', 'Data Management Maturity model: how well it works'], ['Performed', 'level 1, inside projects'], ['Managed', 'level 2, documented in some areas'], ['Defined', 'level 3, one standard across the organisation'], ['Measured', 'level 4, statistics drive decisions'], ['Optimized', 'level 5, continuous improvement'], ['Capability', 'the level of one process area'], ['Maturity', 'a wider rating: an area, a category or the whole model'], ['Work products', 'the documents and records that serve as proof'], ['As-is and to-be', 'where you are and where you decide to go'], ['Initiatives', 'the work that closes the gap'], ['Target', 'a level chosen for a scope and a time, with a reason']],
  [['Governance Management', 'who decides: councils, owners, stewards, policies'], ['Business Glossary', 'what a term means'], ['Metadata Management', 'where a number came from'], ['Lineage', 'the path from the source to the published figure'], ['Impact analysis', 'what will break if something changes'], ['Business metadata', 'terms, definitions and rules'], ['Technical metadata', 'tables, columns, types and code'], ['Operational metadata', 'when it runs, who has access, who governs'], ['Data dictionary', 'the technical description of data'], ['System of record', 'the official source'], ['Custodian', 'IT: runs databases, backups and permissions'], ['N, P, L, F', 'Not, Partially, Largely, Fully implemented'], ['Data Quality category', 'where profiling and cleaning scripts belong']],
]
const reminderOf = (n: number) => ({ label: 'Need a reminder?', html: `<dl>${CONCEPTS[n - 1].map(([term, is]) => `<div><dt>${term}</dt><dd>${is}</dd></div>`).join('')}</dl>` })
const withHelp = (n: number, i: number) => ({ ...pickOfTask(TASKS(n)[i]), help: reminderOf(n) })
const chapter = (n: number, c: Omit<ShortChapter, 'id' | 'num' | 'title' | 'links' | 'also' | 'ideasLabel'> & { also?: ShortChapter['also'] }): ShortChapter => ({
  id: `ch${n}`,
  num: String(n),
  title: DG_CHAPTER_TITLES[n - 1],
  ideasLabel: 'Main ideas',
  also: [],
  // no links: the chapter's test card is above them (ChapterTestCard)
  links: [],
  ...c,
  // the two tasks of the chapter answered by choosing (tryit.json); `question` and `answer` stay for the print
  // "Keep in mind" names answers, so it waits inside the answer; the reminder beside the questions names them all
  reminderAfter: true,
  pick: withHelp(n, 0),
  extraTasks: c.extraTasks?.map((t, i) => ({ ...t, pick: withHelp(n, i + 1) })),
})

// ------------------------------------------------------------------ 1. Foundations
const ch1 = chapter(1, {
  minutes: 8,
  ideas: ideas(
    'Harbour Libraries, a network of 14 branches, sent the city a yearly count of "active members" that was off by 9%. A new library database did not help, because nobody had decided whether a person who only reads e-books counts as active.',
    [
      ['<b>Data governance treats data as an asset of the whole organisation.</b> It sets roles, responsibilities, policies and processes, so that data stays accurate, consistent, secure and responsibly used over its whole life. It works from two sides: from strategy and value down (COBIT, a framework for governing information and technology) and from data quality, metadata (information describing data) and lineage (the path of data from source to report) up (DMM, the Data Management Maturity model).', 'two-ways'],
      ['<b>Three layers answer three questions.</b> Governance asks "are we doing the right things?", management "are we doing things right?", operations "are things done efficiently?". The library board approves privacy rules, managers plan the membership check, desk staff scan cards.', 'layers'],
      ['<b>Complicated problems are solved; complex ones are governed.</b> Complicated work has known steps and an end, so money, tools or staff can fix it. Complex work involves people with competing needs and has no finish line. Moving a catalogue to the cloud is complicated; agreeing on one member rule across 14 branch directors is complex.', 'complex'],
      ['<b>Organisations buy the "T" and forget the "I".</b> About 99% of attention (budget, organisation chart, focus) goes to technology and about 1% to information: IT says information belongs to the business, and no other function is explicitly accountable for it. The library pays for an expensive lending system, yet nobody owns the member list inside it.', 'it-bars'],
      ['<b>Demand now drives the economy, and platforms keep getting smarter.</b> Customers react in real time. Platforms came in five waves: mainframe; client-server and the internet; cloud, mobile and Big Data; accelerators such as AI; autonomous systems. If an app blocks a borrower with no human check, someone must still answer for the data.', 'waves'],
      ['<b>Auditor, advisor and consultant look at different times.</b> The auditor tests evidence of the past, the advisor helps decide now under uncertainty, the consultant offers a plan for the future. Governance lives mostly with the advisor.', 'lenses'],
    ],
  ),
  topics: [
    howto(
      'First decide whether the problem is about meaning and accountability (complex: governance) or about execution and tools (complicated: management or operations). Only then suggest a fix.',
      [
        'Read who is stuck and what failed. If people disagree on a definition or on who owns it, do not pick a tool.',
        'Ask which layer is missing: direction and rules (<b>governance</b>), plans and controls (<b>management</b>) or daily work (<b>operations</b>).',
        'Check which role the speaker is playing: asking for past proof (<b>auditor</b>), framing a choice now (<b>advisor</b>) or proposing a future solution (<b>consultant</b>).',
        'Look for the forgotten "I" (the information in IT): does anyone own the <b>meaning</b> of the data, not only the server?',
      ],
      card('Signals in a text', list(['"Are we doing the right things?" → governance', '"Show me what happened last quarter" → auditor', '"It depends on the trade-off" → advisor', '"Here is the roadmap" → consultant'])),
    ),
    onepager(1, 'Use it when a scenario asks which layer owns a task, whether a problem needs a tool or governance (complicated or complex), or which role is speaking (auditor, advisor, consultant).', 'The one-pager is the summary; the pages below explain it.'),
  ],
  mix: [
    { a: 'Complicated', x: 'Many steps, but experts and budget can finish it.', b: 'Complex', y: 'Competing people, changing needs, no finish line: it has to be governed.' },
    { a: 'Governance', x: 'Evaluates, directs, monitors: the right things?', b: 'Management', y: 'Plans, builds, runs, monitors: things done right?' },
    { a: 'IT department', x: 'Keeps systems and licences running.', b: 'Information ownership', y: 'The business answers for what the data means and whether it is right.' },
    { a: 'Auditor', x: 'Checks past evidence and gives independent proof that records can be trusted, without telling management which solution to choose.', b: 'Consultant', y: 'Offers a future state and a roadmap, often with a tool.' },
    { a: 'Advisor', x: 'Helps leadership decide now; makes the trade-offs clear.', b: 'Consultant', y: 'Comes with a ready answer to put in place.' },
  ],
  reminder: `<h3>Keep in mind</h3>${list([`Meaning and ownership → governance; tools and steps → management or operations.`, `Complex problems have no finish line.`, `Auditor: past. Advisor: now. Consultant: future.`])}`,
  question: task('<b>Harbour Libraries.</b> The director wants to fix the 9% error in "active members" by replacing the lending software next quarter.'),
  answer: answers(
    'branches define "active member" differently, and nobody is accountable for the number sent to the city.',
    'complicated or complex, and the forgotten "I" in IT.',
    'the branches\' own spreadsheets give different counts although they use the same software.',
    'hold the software swap. Bring the governance decision-makers together to name one owner and agree one definition first: a new tool would only automate the old confusion.',
  ),
  extraTasks: [
    {
      question: task('<b>Harbour Libraries.</b> A city inspector asks whether last year\'s borrowing counts were reliable. At the same meeting a vendor pitches a five-year dashboard plan.'),
      answer: answers(
        'two people speak from different times, and the board may mix proof about the past with a sale about the future.',
        'the three lenses: auditor, advisor, consultant.',
        'the inspector asks what happened; the vendor shows a roadmap without looking at past data.',
        'treat them apart. Give the inspector the records, ask an advisor to frame today\'s options, and judge the vendor\'s plan only once the real gap is known.',
      ),
    },
  ],
  extra: where('Session 1 slides, p. 14-15, 18-20, 23, 27-29, 31-33, 36; Session 1 handout, p. 1-5.'),
})

// ------------------------------------------------------------------ 2. From data to value
const ch2 = chapter(2, {
  minutes: 8,
  ideas: ideas(
    'At PulseFit, a chain of 12 gyms, a vendor offers a costly AI system that predicts who will cancel. The finance chief asks whether it will stop falling renewals, although the clubs record cancellations in three ways and nobody owns member data.',
    [
      ['<b>Value comes at the end of a cycle.</b> Raw data becomes information (data in context), then knowledge (patterns), a decision, an action and value, which creates new data. A swipe log becomes monthly visits, then a drop-off trend, a call to the member, a renewed contract.', 'chain'],
      ['<b>Value balances three things:</b> <i>benefits</i> (what stakeholders need), <i>risk</i> (preventing harm without blocking progress) and <i>resources</i> (limited money, time and staff). An AI tool that promises renewals creates no value if it flags paying members wrongly or eats the yearly budget.', 'triangle'],
      ['<b>Stakeholders pull in different directions.</b> No decision pleases everyone, so governance makes the trade-offs visible. Finance wants lower costs, club managers freedom, the privacy officer control, members helpful reminders without spam.', 'stakeholders'],
      ['<b>Four walls stop data from becoming value:</b> <i>unseen value</i> (the board cannot see the return, so nobody funds it), <i>unclear ownership</i> (data is assumed to be IT\'s problem), <i>silos and shadow IT</i> (each area keeps and buys its own data and tools outside the common standards) and <i>regulatory pressure</i> (new rules, no structure to answer them).', 'walls'],
      ['<b>Governance comes before AI, not instead of it.</b> AI multiplies whatever it is fed, conflicting definitions and missing dates included. Define "cancelled member", name an owner and set one measure (KPI, key performance indicator); then try AI in one gym before rolling it out.', 'before-ai'],
      ['<b>Work can be outsourced, accountability cannot.</b> A vendor may run software or clean files, but the organisation still answers to customers and regulators. If an AI vendor leaks members\' health notes, the regulator calls PulseFit, not the vendor\'s sales team.', 'outsourcing'],
    ],
  ),
  topics: [
    {
      id: 'closer',
      label: 'Where it breaks',
      title: 'Two places where the chain breaks quietly',
      html: split(
        '<p>The chain runs from data to information, knowledge, a decision, and an action that brings value.</p><p><b>Shared data threatens the people in the middle, and unchecked quality breaks trust silently.</b> Before governance each unit controls its own figures; common data takes that local power away, while errors nobody checks stay hidden in reports. A shop manager resists a shared sales report because it replaces a private spreadsheet, and nobody notices that 15% of receipts have no date.</p><p><b>Technology speeds up single links; the decision stays mostly human.</b> Apps speed up data to information, BI (business intelligence: reports and dashboards) information to knowledge, AI knowledge to decision, needed because people cannot turn huge volumes of data into insight in time. An unowned decision still breaks the chain: an app logs sales and a dashboard spots empty shelves, yet no value appears if no store manager decides to reorder.</p>',
        card('Four blockers to value', list(['Silos (parts of the organisation that do not share data)', 'No shared meaning', 'No owners', 'Unmonitored quality'])),
      ),
    },
    howto(
      'Follow a broken data promise along the chain from data to value, then check which corner of value or which wall stopped it.',
      [
        'Find the first broken step: no raw data, no shared context (information), no insight (knowledge), an ignored or unowned <b>decision</b> (often the weakest link), or no action (value).',
        'Test all three corners of value: who gets the <b>benefit</b>, which <b>risk</b> grows, which <b>resources</b> are spent or taken from other work?',
        'Name the wall: <b>unseen value</b> (a budget question), <b>unclear ownership</b> (IT and business blame each other), <b>silos and shadow IT</b> (own tools and spreadsheets) or <b>regulatory pressure</b> (a law or an audit).',
        'If someone pitches AI or analytics first, suggest the short order: <b>define, own, measure</b>, then a small pilot before scaling.',
        'Check an outsourcing deal: does the contract try to hand over accountability for definitions, risk or answers to the regulator?',
      ],
      card('Signals in a text', list(['"It could save so many members" → benefits only', '"Every team says IT owns the records" → the ownership wall', '"We bought our own survey tool" → silos and shadow IT', '"Who answers if the vendor fails?" → still us'])),
    ),
    onepager(2, 'Use it for questions about readiness for AI, reports that lead to no action, silos, a missing return on investment, or outsourcing to a vendor.', 'Page 2 of the one-pager has a block 2 as well.'),
  ],
  mix: [
    { a: 'Governance before AI', x: 'Prepare meaning and ownership first.', b: 'Governance instead of AI', y: 'Blocking all innovation until every bit of company data is perfect.' },
    { a: 'Data', x: 'Raw records, such as the time of a swipe.', b: 'Information', y: 'Data with context and meaning, such as "an active visit under rule X".' },
    { a: 'Benefits', x: 'One corner: what stakeholders gain.', b: 'Value', y: 'The balance of benefits, risk and resources together.' },
    { a: 'Outsourced operations', x: 'A vendor runs tools or data pipelines.', b: 'Outsourced accountability', y: 'Impossible: the organisation always answers for the results.' },
    { a: 'Shadow IT', x: 'A department buys its own data tool outside the standards.', b: 'Unclear ownership', y: 'Nobody is named accountable for a shared data asset.' },
  ],
  reminder: `<h3>Keep in mind</h3>${list([`The chain: data, information, knowledge, decision, action, value.`, `Three corners: benefits, risk, resources.`, `Define, own, measure, then pilot.`])}`,
  question: task('<b>PulseFit.</b> A vendor offers a three-month AI tool to predict cancellations for €150k. Clubs record cancellations differently, and the chief executive talks only about how many members it could save.'),
  answer: answers(
    'leadership looks at the benefits corner alone and wants to scale a model on conflicting data that nobody owns.',
    'the three corners of value, and governance before AI.',
    'three cancellation rules across the clubs, no named data owner, no estimate of risk or of opportunity cost (what else that money will no longer pay for).',
    'pause the purchase. Agree one definition of a cancellation, name one owner, set one quality measure, then try it in one club for a short time before deciding to scale.',
  ),
  extraTasks: [
    {
      question: task('<b>PulseFit.</b> Two club managers bought separate survey tools without telling IT. When members ask for their data to be deleted under GDPR (the EU data privacy law), nobody knows where the copies are.'),
      answer: answers(
        'local tools grew into silos, and the company cannot answer a legal request.',
        'the walls: silos and shadow IT, and regulatory pressure, with unclear ownership holding them up.',
        'unapproved survey apps keep copies of member data outside any central list, so deletion requests cannot be met.',
        'name an owner of member data first, list every local store, put the approved tools under common rules and retire the copies. Fixing the ownership wall lets compliance work.',
      ),
    },
  ],
  extra: where('Session 2 slides, p. 5, 7-9, 11-13, 15-19; Session 2 handout, p. 2-10, 17-18, 22-26; Session 1 slides, p. 27.'),
})

// ------------------------------------------------------------------ 3. Governing information and technology
const RACI: [string, string][] = [
  ['Approve the data governance policy', 'A R C I C C'],
  ['Approve the "available bike" definition', 'I I A R C I'],
  ['Settle a dispute between two city hubs', 'I A C R C I'],
  ['Fix 200 duplicate trip records', 'I I I A/R C I'],
  ['Choose the data catalogue software', 'I I C C A/R C'],
  ['Share trip data with city planners', 'I I A R C C'],
]
const ROLES = ['Board', 'Data Council', 'Fleet Owner', 'Data Steward', 'CIO', 'DPO']
const raciTable = `<div class="th-scroll"><table class="th-data dg-raci"><thead><tr><th>Decision at CitySpin</th>${ROLES.map((r) => `<th>${r}</th>`).join('')}</tr></thead><tbody>${RACI.map(([d, row]) => `<tr><th scope="row">${d}</th>${row.split(' ').map((v, i) => `<td data-h="${ROLES[i]}"${v.startsWith('A') ? ' class="dg-a"' : ''}>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`

const ch3 = chapter(3, {
  minutes: 9,
  ideas: ideas(
    'At CitySpin, a bike rental company, the IT lead says "available bike" should be defined by IT because it sits in the app\'s database. The head of fleet operations says it is an operations rule, and the board argues about it every month without settling it.',
    [
      ['<b>Four nested scopes decide who answers.</b> Data governance sits inside the governance of information and technology (I&amp;T), inside corporate governance, inside the wider ecosystem of partners and regulators. "Available bike" is built in I&amp;T, but its effect on the business belongs to the company.', 'nested'],
      ['<b>Each critical decision has exactly one Accountable.</b> A RACI table says who is <b>R</b>esponsible (does the work), <b>A</b>ccountable (signs off and answers; only one), <b>C</b>onsulted (asked before) and <b>I</b>nformed (told after). Two managers sharing the A means neither can be held to it. The filled table is in its own tab.', 'raci-key'],
      ['<b>Three operating models place the decisions.</b> <i>Centralised</i>: headquarters decides. <i>Federated</i>: the centre sets common rules and units decide locally inside them. <i>Decentralised</i>: each unit decides alone. CitySpin picks federated: safety and definitions centrally, docking rules per city.', 'models'],
      ['<b>Governance ties together four things that pull on each other:</b> people, processes, organisation (principles, values, policies, standards) and technology. A new tracking app without new rules or habits creates tension and workarounds.', 'tensions'],
      ['<b>A principle nobody can test is a slogan.</b> A real principle changes what people do, names who decides and lets an auditor see a breach. "Data is our lifeblood" is a slogan; "every public fleet count uses the definition signed by the Fleet Owner" can be tested.', 'slogan'],
      ['<b>Measure where you stand before starting a fix</b> (as you check your weight before a diet): assess the present (as-is), set the target (to-be), then plan the gap. CitySpin runs a short assessment before choosing a data catalogue (a searchable list of what data exists and what it means).', 'assess'],
    ],
  ),
  topics: [
    {
      id: 'raci',
      label: 'RACI table',
      title: 'A filled RACI table: one A in every row',
      html: `<p><b>What it answers:</b> for each decision, who does what. A shared flat buys a fridge: one flatmate compares the models (<b>R</b>, Responsible: does the work), one has the last word and answers for the choice (<b>A</b>, Accountable), the one who knows appliances is asked before (<b>C</b>, Consulted) and the rest are told after (<b>I</b>, Informed). <b>A/R</b>: the same one does it and answers for it.</p><p><b>Read one row aloud</b> (CitySpin is our invented bike rental company): "To approve the data governance policy, the Data Council does the work and the Board answers for it; the Fleet Owner, CIO and DPO are asked first; the Data Steward is told after." Each row has <b>one A</b>, because when two share it neither can be held to it.</p>${raciTable}<p>The <b>DPO</b> (data protection officer) advises on privacy (C) while the business owner decides (A). The <b>CIO</b> (chief information officer, head of IT) owns the software choice, not the business meaning.</p><p><b>Match the decision to the role that answers for its outcome:</b> the board approves policy, the data council settles disputes across units, the data owner approves business definitions and sharing outside (after consulting the DPO), the data steward (the person who looks after terms and quality day to day) fixes everyday errors within agreed rules, and the CIO chooses IT tools.</p>`,
    },
    {
      id: 'closer',
      label: 'Principle traps',
      title: 'Three traps in a principle, and self-assessments',
      html: split(
        `<p>A <b>principle</b> is a rule about decisions: it says what must happen and can be tested, such as "every shared figure has one named owner".</p><p><b>Three ways a principle fails:</b></p>${scores(['Trap', 'Sounds like', 'Why it fails'], [['Slogan', '"Everyone is responsible"', 'Vague: nobody in particular, nothing to test'], ['Project goal', '"Move to the new platform by June"', 'A deadline, not a rule about decisions'], ['Wrong owner', '"The CIO approves definitions"', 'Gives business meaning to IT']])}<p>A valid principle is prescriptive (says what must happen), tied to the problem and testable. "IT defines a late delivery" should become a rule that names the operations owner.</p>`,
        card('Self-assessment rules', '<p>The course offers four short questionnaires: digital transformation (23 items), information (20), data excellence (20) and data governance (16).</p><p>Back every rating with evidence, compare dimensions inside one tool only, never invent proof: "unknown" is a valid finding.</p>'),
      ),
    },
    howto(
      'Find the right scope, give each decision one Accountable, choose an operating model and write one principle that can be tested.',
      [
        'Scope: a sharing rule with partners (<b>ecosystem</b>), a question of business value or meaning (<b>enterprise</b>), a platform or project choice (<b>I&amp;T</b>, information and technology), or a term or quality rule (<b>data</b>)?',
        'For each disputed decision ask who does the work (R), who alone answers (A), who advises before (C) and who hears after (I). Reject an option with two As, or with IT owning business meaning.',
        'Match the model to the pain: numbers that differ between units call for centralised (headquarters decides) or federated (the centre sets common rules, units decide inside them); a slow centre with stable common rules points to federated.',
        'Test a principle twice: does it change a real decision, and can an auditor tell when it is broken? If not, it is a slogan or a project deadline.',
      ],
      card('Signals in a text', list(['Two executives share the A → one of them only', 'Central rules, local decisions → federated', '"Data is our most valuable asset" → a slogan', 'IT defines a business term because it holds the database → wrong owner'])),
    ),
    onepager(3, 'Use it for where data governance sits, which operating model fits, who gets A, R or C, and clashes between the business and IT.', 'On page 2, block 3 holds the rule that principles must be testable.'),
  ],
  mix: [
    { a: 'Accountable', x: 'Exactly one role that signs off and answers for the outcome.', b: 'Responsible', y: 'Does the work; there may be several.' },
    { a: 'Data owner', x: 'A business leader who approves meaning, access and sharing.', b: 'DPO or legal', y: 'Advises on privacy and law; usually not the business owner.' },
    { a: 'Federated', x: 'The centre sets rules, units decide inside them.', b: 'Decentralised', y: 'Each unit sets its own rules.' },
    { a: 'Principle', x: 'A rule about decisions that says what must happen and can be tested.', b: 'Slogan or goal', y: 'A wish such as "value data", or a tool deadline.' },
    { a: 'System custodian', x: 'IT builds and runs the database.', b: 'Owner of meaning', y: 'Decides what counts as an active customer or an available bike.' },
  ],
  reminder: `<h3>Keep in mind</h3>${list([`One A per decision.`, `The business owns meaning, IT owns systems.`, `A principle must be testable.`])}`,
  question: task('<b>CitySpin.</b> The head of IT insists on defining "available bike" inside the app\'s code "because it lives in our database". City hubs want to count bikes waiting for small repairs differently.'),
  answer: answers(
    'the right to decide follows whoever runs the system, not whoever answers for the fleet.',
    'the nested scopes, RACI with one A, and the federated model.',
    'hubs and IT dispute who approves the definition, and no rule separates choosing a platform from defining a business term.',
    'a federated rule: the head of fleet operations (data owner) is A, hubs and IT are C, the data steward drafts it (R) and IT builds it into the app. Disputes go to the data council.',
  ),
  extraTasks: [
    {
      question: task('<b>CitySpin.</b> Management drafts this rule: "Data is a vital CitySpin asset and everyone must keep bike data accurate."'),
      answer: answers(
        'the wording names no owner and no test, so daily reporting will not change.',
        'principles that are effective and can be verified.',
        '"everyone is responsible" makes nobody accountable, and an auditor cannot test whether a report broke the rule.',
        'replace it with: "Every availability figure sent outside uses the approved glossary definition and is signed off by the Fleet Data Owner before release." It is specific, has one owner and can be checked on every report.',
      ),
    },
  ],
  extra: where('Session 3 slides, p. 7, 10-13, 15-18, 20-23, 29-31.'),
})

// ------------------------------------------------------------------ 4. COBIT 2019 and APO14
const ch4 = chapter(4, {
  minutes: 9,
  ideas: ideas(
    'Northside Food Bank supplies 40 community kitchens and writes "aligned with COBIT 2019" in its yearly report to donors. When an independent auditor asks for proof, the team has an unsigned policy file and a folder with a draft glossary.',
    [
      ['<b>Say which lens you use before arguing.</b> One organisation can be read through digital transformation (IDC), data maturity (DMM) or the alignment of I&amp;T with the business (COBIT), and as a consultant, a risk professional or an auditor. For missing stock records an auditor asks for past counts, a risk lead points to spoiled food and rules, a consultant proposes to connect the systems.', 'lenses3'],
      ['<b>COBIT splits governance from management over 40 objectives.</b> Five are in EDM (Evaluate, Direct, Monitor: the board). 35 are in management: APO (Align, Plan, Organise), BAI (Build, Acquire, Implement), DSS (Deliver, Service, Support) and MEA (Monitor, Evaluate, Assess). "Managed" in a name means an outcome reached, not only an action.', 'cobit'],
      ['<b>The goals cascade says why APO14 matters.</b> Stakeholder needs lead to 13 enterprise goals (EG, the business side), linked by primary (P) or secondary (S) ties to 13 alignment goals (AG, the I&amp;T side) and on to the 40 objectives. Donors need reliable reports (EG07, quality of management information), which links mainly to AG10 (quality of I&amp;T management information), which justifies investing in Managed Data.', 'cascade'],
      ['<b>Seven components make a process a working system:</b> processes; organisational structures; information; people, skills and competencies; culture, ethics and behaviour; principles, policies and frameworks; services, infrastructure and applications. A retention process fails if nobody has the skill, nobody owns it and kitchens call errors "IT\'s problem".', 'components'],
      ['<b>APO14 Managed Data has ten practices in three families.</b> No need to learn the numbers, they are on the one-pager: <i>meaning and accountability</i> (14.01 to 14.03), <i>quality</i> (14.04 to 14.07), <i>life cycle and continuity</i> (14.08 to 14.10). Meaning comes first: without it a quality check has no agreed standard.', 'families'],
      ['<b>A document is an intention; operating evidence is proof.</b> An auditor checks three things: is it <i>approved</i> by an accountable owner, is it <i>used</i> in real decisions and reports, is it <i>reviewed</i> on a schedule with measures?', 'evidence'],
    ],
  ),
  topics: [
    {
      id: 'practices',
      label: 'Ten practices',
      title: 'The job of each APO14 practice',
      html: split(
        `<p><b>COBIT 2019</b> is a framework for governing and managing information and technology. <b>APO14 Managed Data</b> is its objective for data (APO: Align, Plan, Organise), with ten <b>practices</b>: the activities that get it done. Read a row as the number and name of a practice, then its job.</p>${scores(['Practice', 'Its job'], [['14.01 Strategy, roles and responsibilities', 'sets direction and owners'], ['14.02 Business glossary', 'sets business terms'], ['14.03 Metadata management', 'maps sources and lineage'], ['14.04 Data quality strategy', 'sets targets'], ['14.05 Data profiling', 'scans data for oddities'], ['14.06 Data quality assessment', 'scores data against the targets'], ['14.07 Data cleansing', 'fixes the errors'], ['14.08 Life cycle of data assets', 'controls data from creation to disposal'], ['14.09 Archiving and retention', 'how long to keep, when to delete'], ['14.10 Backup and restore', 'recovery after a loss']])}`,
        card('One example', '<p>Scanning member files for missing postcodes is <b>profiling</b> (14.05). Checking whether completeness reaches a 98% target is <b>assessment</b> (14.06). Correcting the bad entries is <b>cleansing</b> (14.07).</p>'),
      ),
    },
    {
      id: 'closer',
      label: 'Root causes',
      title: 'From a symptom to the missing component',
      html: split(
        `<p>In COBIT, a practice works only with seven <b>components</b> behind it, from processes and owners to tools. When something hurts, look for the one that is missing.</p><p><b>Peel the layers:</b> a <i>business problem</i> (a goal is hurt, a grant is lost) comes from an <i>I&amp;T problem</i> (stock reports contradict each other), which comes from a <i>component problem</i> (no owner, or no approved policy).</p><p><b>Match the cause to the component:</b> processes are work procedures; structures are owners and councils; policies are written rules; information is inputs and outputs such as glossaries and lineage; people are trained staff; culture is shared responsibility; services and infrastructure are tools and repositories. A glossary in a file half the staff cannot open is an infrastructure gap; managers saying "data is IT's problem" is a culture gap.</p>`,
        card('Design factors', '<p>Size, sector, risk and regulation decide which objectives matter most: no organisation runs all 40 at the same level. What COBIT adds compared with ITIL (practices for IT services), ISO standards or DMM (the Data Management Maturity model) is the cascade that ties each practice to value for the enterprise. A small clinic with billing errors puts its effort into Managed Data first.</p>'),
      ),
    },
    howto(
      'Justify why APO14 matters through the goals cascade, match the symptom to a practice family and to the missing components, then check for real evidence.',
      [
        'Separate the <b>business symptom</b>, the <b>I&amp;T failure</b> and the <b>component gap</b> under them (often a missing owner or policy).',
        'Trace the priority from an <b>enterprise goal</b> to an <b>alignment goal</b> to an <b>objective</b>.',
        'Find the COBIT domain: steering by the board (<b>EDM</b>: Evaluate, Direct, Monitor), planning and data (<b>APO</b>: Align, Plan, Organise), building in projects (<b>BAI</b>: Build, Acquire, Implement), running and restoring (<b>DSS</b>: Deliver, Service, Support), testing and assurance (<b>MEA</b>: Monitor, Evaluate, Assess).',
        'Inside Managed Data pick the practice by its <b>name</b>; add the number only to cite it.',
        'Be strict with evidence: approved? used? owned and reviewed? Drafts and plans do not support the word "aligned".',
      ],
      card('Signals in a text', list(['"Why this objective and not the other 39?" → goals cascade', '"We have an approved policy, teams ignore it" → intention, not evidence', '"A project moves records, audit tests controls" → BAI and MEA', '"No owner, no skills, IT\'s job" → several components'])),
    ),
    onepager(4, 'Use it to place a scenario in a COBIT domain, find an APO14 practice by name and number, or run through the seven components along the bottom.', 'The goals cascade: 13 enterprise goals, 13 alignment goals, 40 objectives.'),
  ],
  mix: [
    { a: 'Document', x: 'A policy or a draft glossary: shows intention only.', b: 'Operating practice', y: 'Approved, really used, owned and reviewed with measures.' },
    { a: 'EDM', x: 'Governance: the board evaluates, directs, monitors.', b: 'MEA', y: 'Management: checks performance, internal controls and assurance.' },
    { a: 'Profiling (14.05)', x: 'Scanning data to find gaps and oddities.', b: 'Assessment (14.06)', y: 'Scoring data regularly against targets; cleansing (14.07) then fixes errors.' },
    { a: 'Archiving (14.09)', x: 'How long to keep and when to delete.', b: 'Backup and restore (14.10)', y: 'Getting data back after a loss. The life cycle (14.08) is the whole path.' },
    { a: 'One process', x: 'Fixing a procedure alone.', b: 'Seven components', y: 'Owners, policies, information, skills, culture and tools together.' },
    { a: 'All 40 alike', x: 'One size for everyone.', b: 'Tailoring', y: 'Design factors decide which objectives matter most.' },
  ],
  reminder: `<h3>Keep in mind</h3>${list([`Cascade: needs, enterprise goals, alignment goals, objectives.`, `Seven components, not one process.`, `Evidence: approved, used, reviewed.`])}`,
  question: task('<b>Northside Food Bank</b> tells donors it is "aligned with COBIT 2019 Managed Data". An auditor finds a neat strategy presentation signed by the director, no named roles for stock data, and three different counts of "meals delivered" across kitchens.'),
  answer: answers(
    'a documented intention is presented as proof of working governance, while roles and common definitions are missing.',
    'document or operating evidence; the seven components; strategy and roles (14.01) and business glossary (14.02).',
    'signed slides exist, yet no role is named and the kitchens report different meal counts.',
    'withdraw the "aligned" claim and report the gap honestly. Name data owners and stewards, approve one definition of "meal delivered" for every kitchen report, then claim alignment.',
  ),
  extraTasks: [
    {
      question: task('<b>Northside Food Bank.</b> After a power surge wipes a local stock database, it turns out nobody has ever tested restoring the backups. Management meanwhile wants an analytics tool for food waste.'),
      answer: answers(
        'the risk to continuity has just shown itself, and the analytics would sit on unprotected, untested data.',
        'priorities through the goals cascade; backup and restore (14.10) against spending on analytics.',
        'backup files exist, but no restore was ever tested; the practice asks for proven recovery, not only for backup jobs.',
        'tested backup and restore first, then glossary and roles, and only then the waste analytics. Not every objective has the same priority.',
      ),
    },
  ],
  extra: where('Session 4 slides, p. 7, 9-10, 12, 15-19; Session 4 case lab, p. 6-17, 19-21; APO14 handout, p. 1-14.'),
})

// ------------------------------------------------------------------ 5. From COBIT to DMM
const LADDER: [string, string][] = [
  ['14.01 Strategy, roles', '2345'],
  ['14.02 Business glossary', '23'],
  ['14.03 Metadata management', '2345'],
  ['14.04 Quality strategy', '34'],
  ['14.05 Profiling', '345'],
  ['14.06 Quality assessment', '45'],
  ['14.07 Cleansing', '234'],
  ['14.08 Life cycle', '234'],
  ['14.09 Archiving, retention', '23'],
  ['14.10 Backup, restore', '2'],
]
const ladder = `<div class="th-scroll"><table class="th-data dg-ladder"><thead><tr><th>Practice</th><th>L2</th><th>L3</th><th>L4</th><th>L5</th></tr></thead><tbody>${LADDER.map(([p, l]) => `<tr><th scope="row">${p}</th>${[2, 3, 4, 5].map((n) => (l.includes(String(n)) ? '<td class="dg-on" aria-label="yes">●</td>' : '<td aria-label="no"></td>')).join('')}</tr>`).join('')}</tbody></table></div>`

const ch5 = chapter(5, {
  minutes: 9,
  ideas: ideas(
    'BayLine Ferries runs six coastal routes. Its managing director hears a rival talk about "data excellence" and demands maturity Level 5 in every data area within 12 months. BayLine has basic policies in finance only and no tested data standards for ticketing or safety logs.',
    [
      ['<b>COBIT is the umbrella, DMM measures how well.</b> COBIT says why and what must exist (goals, objectives, components). CMMI DMM, the Data Management Maturity model of the CMMI family, says how well data management works and what to improve next. COBIT justifies a glossary; DMM checks whether it serves one project or the whole company.', 'umbrella'],
      ['<b>DMM has five categories with 20 process areas, plus 5 supporting processes</b> (measurement, process management, quality assurance, risk, configuration). The categories: Data Management Strategy, Data Governance, Data Quality, Data Operations, Platform and Architecture. Nine of the ten APO14 practices point into DMM; backup and restore (14.10) points to CIS Control 10 (Center for Internet Security, data recovery).', 'categories'],
      ['<b>Each process area follows one template:</b> purpose, goals, core questions (a quick self-check), related areas, practices by level and work products (the evidence). An assessor uses work products to test whether a claim holds.', 'template'],
      ['<b>Five levels, no shortcuts.</b> <b>1 Performed</b> (inside projects, lost when they end), <b>2 Managed</b> (documented, policy in some areas), <b>3 Defined</b> (enterprise-wide, sponsored, trained), <b>4 Measured</b> (statistics drive decisions), <b>5 Optimized</b> (continuous improvement, compared with peers). Measuring before processes are standard only measures noise.', 'levels'],
      ['<b>Capability is per area; maturity is wider.</b> An area reaches Level N only with every practice of Level N and below. Across several areas the organisation stands at its <b>lowest</b> assessed area.', 'weakest'],
      ['<b>The target is a decision with a price.</b> Above what the strategy needs, cost climbs faster than value, so "why not higher" belongs in every good answer.', 'cost-value'],
      ['<b>The plan runs in this order:</b> as-is (with evidence), to-be (decided, not wished), the gap between them, then the initiatives that close it. There is no gap before there is a target.', 'gap'],
    ],
  ),
  topics: [
    {
      id: 'ladder',
      label: 'APO14 levels',
      title: 'Each APO14 practice has its own ladder',
      html: split(
        `<p><b>APO14</b>, the COBIT objective for data, has ten practices. A <b>capability level</b> says how far a practice is developed. Read a row: at which levels this practice has activities.</p>${ladder}<p class="note">A dot: the practice has activities at that capability level (2 to 5).</p>`,
        card('So never say "we do APO14"', '<p>Ask: <b>at which level, and what proves it?</b></p><p>Backup and restore has activities at Level 2 only; the quality strategy starts at Level 3; quality assessment has nothing below Level 4.</p>'),
      ),
    },
    {
      id: 'closer',
      label: 'Reading levels',
      title: 'What changes as maturity grows',
      html: split(
        `<p><b>DMM</b>, the Data Management Maturity model, rates data work on five levels. The table shows how leadership sees data at each one.</p><p><b>Maturity adds infrastructure support practices</b> (policy, planning, resources, oversight, quality assurance) to the functional practices. It can be rated for one area, a category or the whole model.</p>${scores(['Level', 'Leadership sees data as'], [['1 Performed', 'something a project needs'], ['2 Managed', 'an asset of the infrastructure'], ['3 Defined', 'critical for the mission'], ['4 Measured', 'a competitive advantage'], ['5 Optimized', 'a matter of survival']])}`,
        card('Scope the target', '<p>Start with the high-risk domains. A small delivery firm aims at Level 3 for customer billing and parcel tracking and leaves low-risk office supplies at Level 2.</p>'),
      ),
    },
    howto(
      'State the as-is level with evidence, choose a justified target for a clear scope and time, and explain both the initiatives and why not higher.',
      [
        'Do you need to say <b>what must exist</b> (COBIT) or measure <b>how well it exists</b> (DMM, the Data Management Maturity model)? Often both.',
        'Place what you see on the ladder: inside projects (<b>1</b>), documented in a priority area (<b>2</b>), enterprise-wide and sponsored (<b>3</b>), managed by statistics (<b>4</b>), improving and benchmarked (<b>5</b>).',
        'Apply <b>no skipping</b>: a clever Level 4 dashboard does not lift an area that misses a Level 2 policy. No evidence means <b>unknown</b>, not a guess.',
        'Set the target with four things: level, scope (which domains), horizon (by when) and the reason in business risk and benefit. Add <b>why not higher</b>.',
      ],
      card('Signals in a text', list(['"Level 5 next year to beat rivals" → a target is a decision', 'Areas at 3, 3 and 1 → the organisation is at 1', '"Which says what, which how well?" → COBIT and DMM', '"Backups inside DMM?" → no, CIS Control 10'])),
    ),
    onepager(5, 'Use it for the exact level names (1 Performed, 2 Managed, 3 Defined, 4 Measured, 5 Optimized), the four-step plan (as-is, to-be, gap, initiatives) and the contrast with COBIT underneath.', 'Do not trust level names from other sources: they are often shifted.'),
  ],
  mix: [
    { a: 'Capability', x: 'The level of one process area, functional practices only.', b: 'Maturity', y: 'One area, a category or the whole model, with infrastructure support practices; across areas the weakest one decides.' },
    { a: 'Higher is better', x: 'Ambition taken as the target.', b: 'Target decided', y: 'Weighed against cost, risk, resources and strategy.' },
    { a: 'Level 2 Managed', x: 'Documented policies and roles in some areas.', b: 'Level 3 Defined', y: 'One standard across the organisation, sponsored and trained.' },
    { a: 'COBIT or DMM', x: 'Seeing them as rivals to choose between.', b: 'COBIT and DMM', y: 'Partners: COBIT is why and what, DMM is how well.' },
    { a: 'Inside DMM', x: 'Most APO14 practices.', b: 'Outside DMM', y: 'Backup and restore (14.10): CIS Control 10 (Center for Internet Security, data recovery).' },
    { a: 'Average', x: 'A high score cancels a low one.', b: 'Lowest area', y: 'One strong area cannot pull up a weak one.' },
  ],
  reminder: `<h3>Keep in mind</h3>${list([`Performed, Managed, Defined, Measured, Optimized.`, `No skipping; the weakest area decides.`, `As-is, to-be, gap, initiatives, and why not higher.`])}`,
  question: task('<b>BayLine Ferries.</b> The managing director asks for Level 5 in all 20 DMM process areas by next year after reading a competitor\'s press release. Finance has a data policy and meeting minutes; ticketing and cargo have only project spreadsheets.'),
  answer: answers(
    'ambition is treated as a target, against the no-skipping rule, weak evidence and the balance of cost and value.',
    'the five levels, no skipping, the lowest area, and the target as a decision.',
    'finance shows Level 2 signs (policy, minutes), ticketing and cargo Level 1 signs (project spreadsheets). The organisation is not even at Level 2.',
    'no to Level 5 in 12 months. Propose Level 3 in two priority domains (ticketing and passenger safety) in 18 to 24 months: an executive sponsor, owners, a governed glossary. Why not higher: Levels 4 and 5 need statistical maturity and heavy cost that add little before Level 3 works.',
  ),
  extraTasks: [
    {
      question: task('<b>BayLine Ferries.</b> A consultant proposes to start with a company-wide dashboard that scores data quality automatically, because late passenger manifests look bad in the press.'),
      answer: answers(
        'it jumps to measurement with no definitions, quality strategy or basic controls, so it would measure noise.',
        'the APO14 ladders (assessment starts at Level 4) and no skipping.',
        'there is no agreed glossary and no quality strategy across routes, so a threshold has nothing to stand on.',
        'build the base first (roles, glossary, quality strategy for all routes), then profile and assess manifests against agreed rules.',
      ),
    },
  ],
  extra: where('Session 5 slides, p. 7-8, 10-11, 13-15, 17-21; Session 5 case lab, p. 6, 8, 11-12, 19-24; Session 6 handout, p. 1-3; Session 6 slides, p. 14-15.'),
})

// ------------------------------------------------------------------ 6. Data Governance deep dive
const ch6 = chapter(6, {
  minutes: 11,
  ideas: ideas(
    'CoastAir, a small regional airline with 8 routes, gets three on-time departure rates in one week: 82% from operations, 77% from the commercial team, 89% from customer service. All come from real records, yet nobody can say which rules produced the 82% shown to the board.',
    [
      ['<b>Read any maturity model with four questions:</b> what are its <i>levels</i> (steps), <i>domains</i> (what is assessed), <i>dimensions</i> (criteria inside) and <i>artifacts</i> (evidence)? Six models are compared: DAMA-DMBOK, DCAM and CMMI DMM for data management; IBM DG Council, Stanford DG and Gartner EIM for data governance. There is no common benchmark across them, so choose the one that fits the framework you already use (here CMMI DMM, because 9 of 10 APO14 practices point to it).', 'questions'],
      ['<b>Data Governance is the category that oversees the other four.</b> It does not clean data (Data Quality), build pipelines (Platform and Architecture), manage data supply (Data Operations) or write the business case (Data Management Strategy). It approves, defines, traces and checks compliance.', 'pentagon'],
      ['<b>Governance Management has three tiers and four success factors.</b> <i>Executive</i> (data council: approves policy, settles disputes), <i>tactical</i> (data owners: the meaning of their domain and changes to it), <i>operational</i> (stewards keep terms and controls, custodians run the systems). Success needs a charter (the document that sets the council\'s authority and rules), executive oversight, clear roles and a way to handle issues and changes.', 'tiers'],
      ['<b>A business glossary stops several correct-looking numbers from contradicting each other.</b> A full entry has eight elements; the calculation rule, the scope and the owner are the ones most often missing. A rule and a scope settle the argument; a named owner who approves the entry stops it coming back.', 'glossary'],
      ['<b>Metadata comes in three kinds.</b> <i>Business</i> (what it means), <i>technical</i> (where it lives and how it is built), <i>operational</i> (how it is run and governed). Who governs the data is <b>operational</b> metadata, not business.', 'metadata'],
      ['<b>Rate evidence level by level with N, P, L, F</b> (the bands used in SPICE process assessment): Not (0-15%), Partially (15-50%), Largely (50-85%), Fully (85-100%) of the practices are evidenced. A level is achieved when it is Largely or Fully <b>and every level below is Fully</b>. With Level 1 at 100%, Level 2 at 80% and Level 3 at 90%, the result is Level 2.', 'meter'],
    ],
  ),
  topics: [
    {
      id: 'areas',
      label: 'Three areas',
      title: 'Three process areas and how they grow',
      html: split(
        `<p>In DMM, the Data Management Maturity model, the Data Governance category has three <b>process areas</b>: the columns. Read a column from level 1 down: what should be in place at each level. Level 3 in bold is the usual target.</p>${scores(['Level', 'Governance Management', 'Business Glossary', 'Metadata Management'], [['1', 'roles per project', 'terms per project, in conflict', 'scattered models and documents'], ['2', 'charter, policy, RACI and minutes for priority areas', 'a glossary process; published; new projects use it', 'a process to change metadata; lineage, impact analysis, standards'], ['<b>3</b>', '<b>executive sponsor, roll-out plan, all units, measures, training</b>', '<b>enforced company-wide, mapped to fields, changed only after an impact review, exceptions reported</b>', '<b>a strategy set by governance, one governed repository linked to the architecture, approved changes, measures</b>'], ['4', 'statistics show whether behaviour changed', 'kept in the metadata repository; industry terms; statistics', 'one model of metadata on all platforms; quantitative goals'], ['5', 'learns from peers and shares with them', 'business rules and ontologies (formal maps of how concepts relate) linked to terms', 'fixes root causes and predicts improvement']])}`,
        '<!--fig:areas-->',
      ),
    },
    {
      id: 'lineage',
      label: 'Lineage',
      title: 'From the source to the board slide',
      html: split(
        '<p><b>Lineage</b> is the path of a number from the system of record (the official source) through every change to the published figure. <b>Impact analysis</b> looks the other way: which systems and reports will break if something changes, checked before the change is approved, against the real database structures and ETL (extract, transform, load: the jobs that move data).</p><p>At CoastAir the rule changes in the commercial spreadsheet, so its figure cannot agree with the others. If you cannot trace every step, you cannot defend the number. A file made for the occasion is Level 1; a governed central repository is Level 3.</p><p>A bus company that changes how a "delayed trip" is coded first learns from impact analysis that three public dashboards rely on that code.</p>',
        '<!--fig:lineage-->',
      ),
    },
    {
      id: 'closer',
      label: 'Evidence',
      title: 'Starting small, and what counts as evidence',
      html: split(
        '<p><b>Governance Management has three basic functions: building, sustaining and compliance.</b> It builds councils and groups of stewards, sustains decisions and the settling of conflicts, and enforces policies over the life cycle. It starts with priority domains (often master data, the core records such as customers and products) and widens later: a retail chain governs product and customer records before store promotion tables.</p><p><b>Every practice statement counts equally, and a practice with no work product is rated as not implemented,</b> whatever people say. Assessors need tangible items (charters, logs, mappings, measures) at each level and mark what they did not examine as unknown. A cafe chain that says managers review allergen definitions monthly, with no minutes or change log, scores nothing for it.</p>',
        card('Which category is it?', list(['Cleaning scripts, profiling → Data Quality', 'Cloud platforms → Platform and Architecture', 'Business case → Data Management Strategy', 'Report requirements → Data Operations', 'Approving, defining, tracing → Data Governance'])),
      ),
    },
    howto(
      'Sort the problem into who decides (Governance Management), what a term means (Business Glossary) or where a number came from (Metadata Management), then rate each level by work products only.',
      [
        '<b>Check the category first.</b> Cleaning scripts, profiling, cloud platforms, business cases or report requirements are not Data Governance.',
        'Inside Data Governance find the area: no council, owner, steward, escalation or policy is <b>Governance Management</b>; conflicting numbers under one name, a circular definition, no rule, scope or source is <b>Business Glossary</b>; no trace of steps, impact of a change, tables, ETL or refresh times is <b>Metadata Management</b>.',
        'For a glossary entry check the eight elements and watch for: circular ("active = active"), no owner, no rule, unclear scope, no source, two definitions.',
        'For a kind of metadata ask: meaning or rule (<b>business</b>), table, field or code (<b>technical</b>), when it runs, who has access, who governs (<b>operational</b>).',
        'For N, P, L, F (Not, Partially, Largely, Fully implemented) go <b>from Level 1 upwards</b>. A level is achieved only if it is Largely or Fully implemented and every level below is Fully. A level that is only Partially or Not implemented is not achieved, and the rating stays under it.',
      ],
      card('Signals in a text', list(['"Active = active", no owner → glossary flaws', '"Who stewards it?" → operational metadata', 'L1 100%, L2 80%, L3 90% → Level 2', '"Can we trace this number?" → metadata and lineage'])),
    ),
    onepager(6, 'Use it for the three process areas and what Level 3 asks for: a council, a charter, decision rights, measures and training.', 'The Session 6 reference sheet with levels, metadata types and the DMM map is worth practising with while you study.'),
  ],
  mix: [
    { a: 'Operational metadata', x: 'Refresh times, access rights, steward and governing body.', b: 'Business metadata', y: 'Term, definition, allowed values, business and quality rules.' },
    { a: 'Business glossary', x: 'Agreed business meaning and rules, for people.', b: 'Data dictionary', y: 'Technical metadata: tables, columns, types, code.' },
    { a: 'Cleansing, profiling', x: 'Fixing and scanning data: the Data Quality category.', b: 'Data Governance', y: 'Sets rules, approves definitions, traces metadata, checks compliance.' },
    { a: 'Strong Level 3', x: 'L1 100%, L2 80%, L3 90% claimed as Level 3.', b: 'Level 2', y: 'Level 2 is only Largely, so nothing above it counts.' },
    { a: 'Custodian', x: 'IT: runs databases, backups, permissions.', b: 'Owner and steward', y: 'The business leader approves meaning; the steward keeps rules and terms day to day.' },
    { a: 'One model\'s score', x: 'A DAMA result beside a DMM result.', b: 'A benchmark', y: 'There is none across models: levels, units and criteria differ.' },
  ],
  reminder: `<h3>Keep in mind</h3>${list([`Who decides, what it means, where it came from.`, `Stewardship is operational metadata.`, `A level counts only if all below are Fully.`])}`,
  question: task('<b>CoastAir</b> publishes three on-time rates in one week: 77%, 82% and 89%. A draft glossary says: "On-time departure: a flight that leaves on time. Owner: none. Source: flight logs."'),
  answer: answers(
    'three glossary faults at once: a circular definition, no calculation rule or scope, no owner to approve and keep one meaning.',
    'the eight elements of a glossary entry, and the roles of Governance Management.',
    '"on time" is defined by "on time"; no minute limit, no exclusions, no steward, no owner.',
    'the head of operations (owner) signs a full version 1.0: numerator, denominator and the time limit (for example 15 minutes), scope (scheduled passenger flights; weather diversions in or out, said openly), steward and system of record, enforced by a compliance check and a log of exceptions.',
  ),
  extraTasks: [
    {
      question: task('<b>CoastAir</b> scores its Metadata Management evidence: Level 1 90%, Level 2 75%, Level 3 88%. A manager says "we are at Level 3, since Level 3 is 88%". The list of business metadata includes "Data steward: operations support".'),
      answer: answers(
        'two errors: the rule of levels below is ignored, and a governance fact is filed under the wrong kind.',
        'the N, P, L, F rule and the three kinds of metadata.',
        'Level 2 is only Largely implemented (75%, below 85%); who stewards data is operational metadata.',
        'report Level 2, close the remaining Level 2 gaps (such as a change log or impact analysis) until it passes 85% before claiming Level 3, and move steward, access and refresh details to operational metadata.',
      ),
    },
  ],
  extra: where('Session 6 slides, p. 7-12, 14-21, 24-29, 31-38, 40-45, 47-49; Session 6 handout, p. 1-10; Session 6 reference sheet, p. 1-5.'),
})

// ------------------------------------------------------------------ Exam sprint
const SPRINT: [string, string, number, string][] = [
  ['"We bought a new tool, but the report is still wrong."', 'Complex problem; the forgotten "I" in IT', 1, 'Buy a better tool or add IT staff'],
  ['"Who checks that we are doing the right things?"', 'Governance, not management or operations', 1, 'Management or operations'],
  ['"Show me proof of what happened last quarter."', 'Auditor: the past, assurance', 1, 'Consultant with a roadmap'],
  ['"It depends on our risk appetite and trade-offs."', 'Advisor: the present, support for a decision', 1, 'Auditor, who only tests past records'],
  ['A vendor pitches AI before definitions are agreed.', 'Governance before AI: define, own, measure', 2, 'Approve the pilot at once, or ban AI until data is perfect'],
  ['The finance chief talks only about savings.', 'Value: benefits, risk, resources', 2, 'Benefits alone are value'],
  ['A team bought a survey app on its own card.', 'Silos and shadow IT', 2, 'Unseen value, or a technical bug'],
  ['Every team says IT owns the customer records.', 'Unclear ownership, the wall that holds the others', 2, 'Let IT decide the business meaning'],
  ['"If the vendor\'s model fails, who answers to the regulator?"', 'Accountability cannot be outsourced', 2, 'The vendor, under the contract'],
  ['Two executives share the A on one decision.', 'RACI: exactly one Accountable', 3, 'Keep both, as both are senior'],
  ['The centre sets rules, units decide inside them.', 'Federated operating model', 3, 'Centralised or decentralised'],
  ['"Data is our greatest asset; everyone is responsible."', 'A slogan, not a testable principle', 3, 'A good principle'],
  ['IT wants to define "active customer" since it sits in the database.', 'Decision rights follow business accountability', 3, 'Let the CIO set the definition'],
  ['Why APO14 and not the other 39 objectives?', 'Goals cascade: enterprise goal, alignment goal, objective', 4, 'All 40 apply equally'],
  ['An approved policy exists, yet teams ignore it.', 'Intention against operating evidence', 4, 'Mark the practice as implemented'],
  ['A project moves records; audit tests controls.', 'BAI (build) and MEA (assess)', 4, 'Put everything under EDM or DSS'],
  ['No owner, no skills, "errors are IT\'s job".', 'Seven components of a governance system', 4, 'Rewrite the process only'],
  ['Which framework says what, which how well?', 'COBIT (why and what), DMM (how well)', 5, 'They compete; choose one'],
  ['The board wants Level 5 next year to beat rivals.', 'The target is a decision: why not higher', 5, 'Agree, ambition matters'],
  ['Areas at Level 3, 3 and 1.', 'The weakest area decides maturity: 1', 5, 'Average them to 2 or 3'],
  ['Is backup and restore (14.10) inside DMM?', 'No: COBIT points to CIS Control 10', 5, 'Look under Data Quality'],
  ['A definition says "active = active", no date, no owner.', 'Glossary flaws: circular, no rule, scope or owner', 6, 'Buy a data catalogue'],
  ['Where does "who stewards the data" belong?', 'Operational metadata', 6, 'Business metadata'],
  ['L1 100%, L2 80%, L3 90%: which level?', 'Level 2: Level 2 is not Fully (85%)', 6, 'Level 3, since L3 is 90%'],
]

const sprint: ShortChapter = {
  id: 'sprint',
  num: '★',
  title: 'Exam sprint',
  minutes: 30,
  time: '30-60 min',
  single: true,
  ideasLabel: 'Exam sprint',
  ideas: `<p>For the last minutes before the exam: find the signal in the scenario, name the concept, and avoid the usual wrong answer.</p>${scores(['Signal in the text', 'Concept', 'Session', 'Typical wrong answer'], SPRINT.map(([signal, concept, session, wrong]) => [signal, concept, String(session), wrong]))}<div class="th-remind dg-facts"><h3>Three facts sources often mix up</h3><p>Summaries and AI notes differ here. Learn these versions, and trust the course slides if in doubt:</p>${list(['Maturity levels are <b>Performed, Managed, Defined, Measured, Optimized</b>.', 'COBIT 2019 has <b>13 enterprise goals and 13 alignment goals</b>.', 'APO14 is <b>Managed Data</b>.'])}</div>`,
  topics: [],
  mix: [],
  question: '',
  answer: '',
  also: [],
  links: [],
}

export const CHAPTERS: ShortChapter[] = [ch1, ch2, ch3, ch4, ch5, ch6, sprint]
