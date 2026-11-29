// Learning Center content: paths by role, technology primers, the glossary and
// the methods behind the numbers. Written content, not data. Primer makers are
// slugs in COMPANIES, so their revenue growth comes live from SEC filings; they
// are suppliers in the app that make the part, not Avnet's line card.

export type Role = "seller" | "fae" | "pm" | "leader";

export const ROLES: { id: Role; label: string }[] = [
  { id: "seller", label: "Seller" },
  { id: "fae", label: "FAE" },
  { id: "pm", label: "Product manager" },
  { id: "leader", label: "Sales leader" },
];

export interface Step {
  page: string;
  href: string;
  why: string;
}

export const PATHS: Record<Role, Step[]> = {
  seller: [
    { page: "Market Cycle", href: "/cycle", why: "Where the industry is in the cycle, and what that means for a customer's orders." },
    { page: "Market News", href: "/news", why: "Stories with a line on why each matters to a customer." },
    { page: "Company Profiles", href: "/network", why: "A supplier or customer at a glance before a call." },
    { page: "QBR Prep", href: "/tools/qbr", why: "A brief for the meeting, built from the profile, news and the cycle." },
    { page: "Technology primers", href: "/learn#primers", why: "What a part is, where it's used and what to ask." },
  ],
  fae: [
    { page: "Technology primers", href: "/learn#primers", why: "The parts you design in, and the questions that open a design." },
    { page: "Design Pipeline", href: "/design-pipeline", why: "Registrations from submission to billing, and what has stalled." },
    { page: "Company Profiles", href: "/network", why: "The supplier's results and what management said about demand." },
    { page: "Line Cards", href: "/line-cards", why: "Who else carries a supplier, and recent franchise moves." },
    { page: "Supply Chain", href: "/supply-chain", why: "Lead times and supply before you commit a customer to a part." },
  ],
  pm: [
    { page: "Market Share", href: "/market-share", why: "Avnet's share by segment, supplier and region, and how sure it is." },
    { page: "Code Mapping", href: "/tools/mapping", why: "How product codes map to market categories, and what needs review." },
    { page: "Supply Chain", href: "/supply-chain", why: "Lead times, prices and what suppliers say about allocation." },
    { page: "Line Cards", href: "/line-cards", why: "Coverage, overlap and white space across distributors." },
    { page: "Earnings", href: "/earnings", why: "Who reports this week, how each group is doing, and every company ranked on one measure. Each supplier's own quarter is on its company profile." },
  ],
  leader: [
    { page: "Market Overview", href: "/overview", why: "The market this week, in the numbers that matter." },
    { page: "Performance Tracker", href: "/performance", why: "Billings, bookings, backlog and the regions behind them." },
    { page: "Customers & End Markets", href: "/customers", why: "Which markets drive growth, and whether demand is behind it." },
    { page: "Market Cycle", href: "/cycle", why: "Where the industry is in the cycle, stage by stage." },
    { page: "Avnet vs Arrow", href: "/competitive", why: "The head-to-head, with talking points." },
  ],
};

export interface Primer {
  slug: string;
  name: string;
  /** One line for the grid. */
  summary: string;
  /** Alt text for the illustration. */
  alt: string;
  whatItIs: string;
  uses: { name: string; detail: string }[];
  questions: string[];
  /** Company slugs from COMPANIES. */
  makers: string[];
  /** Glossary terms to show beside the primer. */
  related: string[];
}

export const PRIMERS: Primer[] = [
  {
    slug: "microcontrollers",
    name: "Microcontrollers",
    summary: "A small computer on one chip that runs the embedded software in most electronic products.",
    alt: "Line drawing of a square microcontroller package with pads on each side",
    whatItIs:
      "A microcontroller (MCU) puts a processor core, memory and peripherals such as timers, converters and communication ports on one chip, so a product can run its control software without separate parts. They are sorted by core width (8, 16 or 32 bits), by memory and by the peripherals they carry, and most new designs use 32-bit Arm cores. Once an MCU is designed in, its software ties the product to that family for years.",
    uses: [
      { name: "Industrial control", detail: "motor drives, sensors, programmable controllers and meters" },
      { name: "Automotive", detail: "body electronics, lighting, battery management and small control units" },
      { name: "Consumer and appliances", detail: "remote controls, white goods, toys and power tools" },
      { name: "Connected devices", detail: "wireless MCUs for smart home, wearables and asset trackers" },
    ],
    questions: [
      "Which core and family is the current design on, and how much of the software would move with it?",
      "What memory and peripherals does the next version need, and is the current part running out of either?",
      "Does the product need wireless, security or functional safety certification?",
      "What volumes and lifetime does the programme need, and is a second source required?",
      "Which development tools and boards does the team already use?",
    ],
    makers: ["microchip", "nxp", "texas-instruments", "silicon-labs"],
    related: ["Design registration (DRMS)", "Lead time"],
  },
  {
    slug: "sic-mosfets",
    name: "SiC MOSFETs",
    summary: "Power switches made of silicon carbide that waste less energy at high voltage than silicon.",
    alt: "Line drawing of a TO-247 power transistor with three leads",
    whatItIs:
      "A silicon carbide (SiC) MOSFET is a power transistor that switches high voltages with lower losses than silicon devices, so designs run cooler, smaller and more efficiently. SiC is a wide-bandgap material, which lets the device block more voltage in a thinner layer and run at higher temperatures. They come as discrete packages such as TO-247 or as modules, usually rated 650 V to 1,700 V.",
    uses: [
      { name: "Electric vehicles", detail: "traction inverters and on-board chargers, especially on 800 V platforms" },
      { name: "Charging", detail: "DC fast chargers" },
      { name: "Renewables and storage", detail: "solar inverters and battery storage converters" },
      { name: "Industrial", detail: "motor drives, power supplies and uninterruptible power" },
    ],
    questions: [
      "What bus voltage does the power stage run at, and is it moving from 400 V to 800 V?",
      "What switching frequency and efficiency is the design aiming for?",
      "Discrete packages or power modules, and what does the thermal design allow?",
      "Which gate driver and protection scheme will be used?",
      "What qualification does the product need (automotive or industrial), and when does production start?",
    ],
    makers: ["wolfspeed", "onsemi", "microchip"],
    related: ["Lead time", "Book-to-bill"],
  },
  {
    slug: "mlccs",
    name: "MLCCs",
    summary: "Tiny ceramic capacitors, used by the hundreds on every board to smooth and filter power.",
    alt: "Line drawing of three chip capacitors, one cut open to show stacked layers",
    whatItIs:
      "A multilayer ceramic capacitor (MLCC) stacks hundreds of thin ceramic and metal layers in a chip a millimetre or two long. They store a small charge close to the chips they serve, steadying supply rails and filtering noise. They are chosen by capacitance, voltage, size (such as 0402 or 0603) and dielectric (such as C0G or X7R); a smartphone uses around a thousand, an electric vehicle many thousands.",
    uses: [
      { name: "Power rails", detail: "decoupling next to processors, memory and FPGAs" },
      { name: "Automotive", detail: "every control unit, with automotive-grade parts" },
      { name: "Communications", detail: "filtering in radios, base stations and network equipment" },
      { name: "Consumer", detail: "phones, laptops and wearables, where size matters most" },
    ],
    questions: [
      "Which sizes and dielectrics does the bill of materials use most, and are any on long lead times?",
      "Are any parts single-sourced, and can a second source be qualified?",
      "Does the design need automotive-grade (AEC-Q200) parts?",
      "Is the board moving to smaller case sizes to save space?",
      "How much buffer stock does the customer hold, and how does it plan for allocation?",
    ],
    makers: ["vishay"],
    related: ["IP&E", "Lead time"],
  },
  {
    slug: "connectors",
    name: "Connectors",
    summary: "The parts that join boards, cables and modules, chosen for current, speed and the environment.",
    alt: "Line drawing of a board-to-board connector plug and receptacle",
    whatItIs:
      "A connector joins two parts of a system so they can be assembled, serviced or replaced: board to board, wire to board, cable to cable or to the outside world. Each is chosen by pitch, current, signal speed, mating cycles and how it holds up to vibration, heat and moisture. Connectors are usually specified early and stay for the product's life, so they are a long-running line of business once won.",
    uses: [
      { name: "Automotive", detail: "wire harnesses, sensors and high-voltage battery connections" },
      { name: "Data centre", detail: "high-speed board-to-board, backplane and cable assemblies" },
      { name: "Industrial", detail: "circular and rugged connectors for machines and controls" },
      { name: "Consumer and computing", detail: "USB, card edge and flexible circuit connectors" },
    ],
    questions: [
      "What signals and currents pass through the connection, and at what speed?",
      "What does the environment demand: vibration, sealing, temperature?",
      "How many mating cycles does the product need over its life?",
      "Is the design locked to a part number, or can an equivalent be offered?",
      "Does the customer buy cable assemblies, or build them?",
    ],
    makers: ["amphenol", "te-connectivity", "bel-fuse"],
    related: ["IP&E", "Franchise agreement"],
  },
  {
    slug: "fpgas",
    name: "FPGAs",
    summary: "Chips whose logic is programmed after manufacture, for designs that need custom hardware without a custom chip.",
    alt: "Line drawing of a ball grid array chip with a grid of logic blocks",
    whatItIs:
      "A field-programmable gate array (FPGA) is a chip of configurable logic blocks and connections that engineers program after it is made, so one part can act as custom hardware. They suit designs that need fast parallel processing, unusual interfaces, or the ability to change after launch, in volumes too small for a custom chip. Families range from small, low-power devices to large ones with processors and high-speed transceivers built in.",
    uses: [
      { name: "Communications", detail: "wireless and wired network equipment" },
      { name: "Industrial and vision", detail: "machine vision, motor control and test equipment" },
      { name: "Aerospace and defence", detail: "radar, signal processing and radiation-tolerant designs" },
      { name: "Data centre", detail: "network acceleration and interface bridging" },
    ],
    questions: [
      "What does the FPGA do in the design: interfaces, processing, or both?",
      "How much logic, memory and transceiver speed does it need?",
      "Which design tools does the team use, and how locked in are they?",
      "Is power or cost pushing toward a smaller device, or a different architecture?",
      "What production lifetime and supply guarantees does the programme need?",
    ],
    makers: ["lattice", "amd", "microchip"],
    related: ["Design registration (DRMS)", "WSTS categories"],
  },
  {
    slug: "power-management",
    name: "Power management ICs",
    summary: "The chips that turn one supply into the voltages every other part needs, and do it efficiently.",
    alt: "Line drawing of a power chip beside an inductor and capacitors joined by traces",
    whatItIs:
      "Power management ICs convert, regulate and monitor power on a board. Switching regulators (buck, boost) change voltages efficiently with an inductor; linear regulators are simpler and quieter; PMICs combine several rails with sequencing and monitoring. Nearly every design has several, chosen by input and output voltage, current, efficiency, noise and size, and they are often designed in alongside the processor they power.",
    uses: [
      { name: "Processors and FPGAs", detail: "the core, memory and input-output rails they need, in order" },
      { name: "Automotive", detail: "converting the 12 V or 48 V battery for control units" },
      { name: "Industrial", detail: "24 V factory supplies down to logic levels" },
      { name: "Battery products", detail: "charging, fuel gauging and long standby life" },
    ],
    questions: [
      "What input voltage does the board start from, and which rails does it need?",
      "Which processor or FPGA is being powered, and does its maker recommend a PMIC?",
      "What matters most: efficiency, noise, size or cost?",
      "Does the design need automotive or functional safety qualification?",
      "Would a module save the team design time compared with discrete parts?",
    ],
    makers: ["texas-instruments", "analog-devices", "monolithic-power", "power-integrations", "onsemi"],
    related: ["WSTS categories", "Design registration (DRMS)"],
  },
];

export const GLOSSARY: { term: string; definition: string }[] = [
  {
    term: "TAM (total addressable market)",
    definition: "All revenue in a market segment worldwide, whoever sells it. From WSTS, Gartner or the IP&E forecast.",
  },
  {
    term: "SAM (serviceable available market)",
    definition:
      "The part of TAM Avnet could serve: the regions it operates in, the product lines it carries, and the share sold through distribution.",
  },
  { term: "SOM (serviceable obtainable market)", definition: "What Avnet actually wins: its billings in the segment." },
  { term: "Market share", definition: "SOM divided by TAM for the same segment and period, joined through the code map." },
  {
    term: "Book-to-bill",
    definition: "Orders booked divided by sales billed in the same period. Above 1 means orders are arriving faster than they ship.",
  },
  { term: "Backlog", definition: "Orders taken but not yet shipped." },
  {
    term: "Billings (last 12 months)",
    definition: "Avnet's word for revenue: what it invoiced. Adding the last four quarters smooths out the swings between them.",
  },
  {
    term: "Design-approved billings",
    definition: "The share of billings on parts carrying DRMS status 04: demand Avnet created by designing the part in, not just orders it took.",
  },
  {
    term: "Approved pipeline",
    definition: "Estimated annual billings on approved design registrations that are not billing yet.",
  },
  {
    term: "Active customers",
    definition: "Parent companies Avnet billed at least once in the last 12 months. Subsidiaries roll up to their parent.",
  },
  {
    term: "Backlog coverage",
    definition: "Backlog divided by one quarter of billings: how many quarters of shipments are already on order.",
  },
  {
    term: "Gross margin",
    definition:
      "Gross profit as a share of revenue, after the cost of the goods sold. Distributors run near 10 to 12%, chip makers above 50%, so compare within a group.",
  },
  {
    term: "Operating margin",
    definition: "Operating profit as a share of revenue: what is left after cost of sales and the cost of running the business.",
  },
  {
    term: "Free cash flow",
    definition:
      "Cash from operations minus capital spending. Distributors often make the most cash in a downturn, as they sell inventory they no longer replace.",
  },
  {
    term: "Diluted EPS",
    definition:
      "Net income divided by the average share count, including options and convertible stock that could become shares. Fourth quarters come from annual reports.",
  },
  {
    term: "Revenue growth (year on year)",
    definition: "Revenue in a quarter against the same quarter a year earlier, so seasonal swings cancel out.",
  },
  {
    term: "Customer concentration",
    definition: "How much of billings comes from the largest customers. A high share means losing one account moves the total.",
  },
  {
    term: "Hyperscaler capex",
    definition: "Capital spending by the largest cloud companies on data centers, servers and chips. A lead signal for AI demand.",
  },
  {
    term: "Free cash flow margin",
    definition: "Free cash flow as a share of revenue: the cash a company keeps from each revenue dollar after capital spending.",
  },
  {
    term: "Mapping confidence",
    definition: "How sure the code map is that a segment's Avnet product codes match its market category, rated High, Medium or Low.",
  },
  {
    term: "Supply-chain revenue",
    definition:
      "The combined revenue of the listed component makers, distributors, EMS providers and equipment makers, against the same quarter a year earlier. Its sign and direction give the cycle label.",
  },
  {
    term: "Companies growing",
    definition: "The share of supply-chain companies whose revenue rose on the same quarter a year earlier. It shows how broad growth is.",
  },
  {
    term: "Commentary tone",
    definition:
      "Which way management says something is moving against the quarter before (improving, steady, weakening or mixed), as Claude reads the earnings release. It is the direction, never the level: demand that is weak but unchanged is steady. Longer lead times count as improving, because they mean demand is outrunning supply.",
  },
  {
    term: "Net tone",
    definition: "For one release, the topics management says are improving minus the topics it says are weakening. Topics it gives no direction for don't count.",
  },
  {
    term: "Tone diffusion",
    definition:
      "Of the companies that gave a topic a direction, the share saying it improved minus the share saying it weakened, in points from −100 to +100. Press releases lean upbeat, so read the change from one quarter to the next rather than the level.",
  },
  {
    term: "Median revenue growth",
    definition: "Revenue growth on a year ago for the middle company of those that have filed the quarter, so no single large company sways it.",
  },
  {
    term: "Distributor inventory",
    definition: "Inventory days across the listed distributors. It usually turns before chip makers' revenue does.",
  },
  {
    term: "Approval rate",
    definition: "Design registrations the supplier approved as a share of those Avnet submitted in the last 12 months.",
  },
  { term: "Lead time", definition: "Weeks from order to delivery for a part. Rising lead times usually mean supply is tightening." },
  {
    term: "Design registration (DRMS)",
    definition: "A record that Avnet helped a customer design a supplier's part into a product. Approved registrations protect future sales.",
  },
  { term: "DRMS status 04", definition: "Design-approved. Billings carrying this status count as design-approved revenue." },
  { term: "Line card", definition: "The list of suppliers a distributor is authorised to sell." },
  {
    term: "Franchise agreement",
    definition: "A supplier's authorisation for a distributor to sell its parts, usually with support and pricing terms.",
  },
  { term: "IP&E", definition: "Interconnect, passive and electromechanical components: connectors, capacitors, resistors, relays, switches." },
  {
    term: "WSTS categories",
    definition:
      "World Semiconductor Trade Statistics product groups: discretes, optoelectronics, sensors, and integrated circuits (analog, micro, logic, memory).",
  },
  {
    term: "PCC codes",
    definition: "Avnet's three-level product classification used in APAC and Farnell, mapped to external categories in the code map.",
  },
  {
    term: "Code map",
    definition: "The table that joins Avnet's product codes to external market categories. Every market share figure goes through it.",
  },
  {
    term: "Mapped billings",
    definition: "Avnet billings whose product codes map to a market category in the code map. Only these count toward market share.",
  },
  {
    term: "Validated categories",
    definition: "Market categories whose mapping to Avnet's product codes a product manager has checked and accepted.",
  },
  {
    term: "Share of Avnet and Arrow",
    definition:
      "Avnet's reported revenue as a share of its own and Arrow's together, from SEC filings. A live stand-in for market share while Avnet's billings and the code map are mock.",
  },
  {
    term: "Growth over makers",
    definition:
      "How much faster Avnet's revenue grew on a year ago than the combined revenue of the component makers it distributes, in percentage points.",
  },
  {
    term: "Holding share",
    definition: "What Avnet would bill if it kept today's share of every segment while each market grows as forecast. The baseline a scenario is measured against.",
  },
  {
    term: "Compound annual growth",
    definition: "The steady rate a year that takes a figure from its start to its end over the period, each year growing on the one before.",
  },
  { term: "Inventory days", definition: "Inventory at quarter end against one quarter of cost of sales, expressed in days." },
  { term: "Cash conversion cycle", definition: "Inventory days plus receivable days minus payable days." },
  {
    term: "Fiscal and calendar quarter",
    definition: "Companies report on their own fiscal calendars. The app lines them up on calendar quarters for comparison.",
  },
  {
    term: "Results 8-K (Item 2.02)",
    definition: "The SEC filing a company makes when it reports results; the press release is attached as Exhibit 99.1.",
  },
  {
    term: "Capacity utilization",
    definition: "Output as a share of what factories could produce. High utilization usually comes before longer lead times.",
  },
  { term: "Producer price index", definition: "The change in prices manufacturers receive for their products, from the Bureau of Labor Statistics." },
];

export const METHODS: { title: string; body: string; href?: string }[] = [
  {
    title: "Market share",
    body: "Avnet billings in a segment divided by the segment's market size for the same period. Segments are joined through the code map, so each figure carries the confidence of its mapping.",
    href: "/market-share",
  },
  {
    title: "TAM, SAM and SOM",
    body: "SAM is TAM times geographic coverage, product line coverage and channel share. SOM is Avnet billings where the technology maps to the segment. From PRD section 7.",
    href: "/tam",
  },
  {
    title: "The code map",
    body: "Avnet's technology and PCC codes are matched to WSTS, Gartner and IP&E categories, suggested from the material master and validated by product managers.",
    href: "/tools/mapping",
  },
  {
    title: "Fourth quarters from annual reports",
    body: "Companies report the fourth quarter only inside the full year, so it is the annual figure minus the first nine months. EPS derived this way is approximate.",
  },
  {
    title: "Cycle label",
    body: "Expansion or contraction is the sign of combined supply-chain revenue growth; accelerating or slowing is whether it rose from the quarter before.",
    href: "/cycle",
  },
  {
    title: "Earnings dates",
    body: "Estimated from when each company filed its results for the same quarter a year earlier, moved forward 364 days.",
  },
  {
    title: "AI summaries",
    body: "News angles and management commentary are written by Claude from the source text only. They can be wrong; each links to its source.",
  },
];
