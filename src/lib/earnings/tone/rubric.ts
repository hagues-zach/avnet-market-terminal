// The tone rubric: what improving, steady, weakening and mixed mean for each
// topic, with two short examples of each. It is rendered into the system prompt
// (./prompt.ts) and cited by the eval sheet, so a change here is a change of
// PROMPT_VERSION. The examples are written for this rubric, not taken from any
// company's release. Pure.

export const TOPICS = ["demand", "inventory", "leadTimes", "pricing", "channel", "guidance", "endMarkets"] as const;
export type Topic = (typeof TOPICS)[number];

export const TOPIC_LABELS: Record<Topic, string> = {
  demand: "Demand",
  inventory: "Inventory",
  leadTimes: "Lead times",
  pricing: "Pricing",
  channel: "Channel",
  guidance: "Guidance",
  endMarkets: "End markets",
};

export const TONES = ["improving", "steady", "weakening", "mixed"] as const;
export type Tone = (typeof TONES)[number];

export interface TopicRubric {
  /** What the topic covers. */
  covers: string;
  /** What "improving" means for it, in a line. */
  direction: string;
  examples: Record<Tone, [string, string]>;
}

export const RUBRIC: Record<Topic, TopicRubric> = {
  demand: {
    covers: "Bookings, orders, backlog, book-to-bill, design wins turning into orders, and demand trends management describes.",
    direction:
      "Improving means demand is stronger than in the prior period: orders up, backlog building, book-to-bill rising, or growth management attributes to stronger or accelerating demand. Steady is a level with no movement (\"demand remains robust\").",
    examples: {
      improving: ["Bookings increased sequentially for the third consecutive quarter.", "Book-to-bill was above one in every region, up from below parity last quarter."],
      steady: ["Order rates were consistent with the prior quarter.", "Demand remained at the levels we saw last quarter."],
      weakening: ["Customers pushed out orders as the quarter progressed.", "Backlog declined from the prior quarter."],
      mixed: ["Data center orders accelerated while industrial bookings fell.", "Bookings rose in Asia but softened in Europe and the Americas."],
    },
  },
  inventory: {
    covers: "The company's own inventory, and inventory held by customers or in the distribution channel.",
    direction:
      "Improving means inventory is moving toward healthy or target levels: excess being worked down, days of inventory falling toward target, customers finishing destocking. Inventory falling toward target is improving for the supply chain even though it means lower shipments today. Rising above target, or customers still destocking more than before, is weakening.",
    examples: {
      improving: ["Inventory days declined by 12 days, approaching our target range.", "Customer inventory digestion is largely behind us."],
      steady: ["Inventory was flat sequentially and within our target range.", "Channel inventory remained at about eleven weeks."],
      weakening: ["Inventory rose to 180 days as revenue declined.", "Customers continued to reduce inventory, at a faster pace than last quarter."],
      mixed: ["Our own inventory fell, while distributor inventory increased.", "Automotive customers finished destocking but industrial customers are still reducing inventory."],
    },
  },
  leadTimes: {
    covers: "Lead times, supply constraints, capacity, utilisation, allocation and expedites.",
    direction:
      "Improving means the market is tightening: lead times lengthening, utilisation rising, capacity being added for demand, supply constraints because demand exceeds supply. Weakening means it is loosening: lead times shortening, underutilisation, idle capacity. This reads the cycle, not the buyer's convenience.",
    examples: {
      improving: ["Lead times extended on several product lines as demand outpaced supply.", "Factory utilisation increased to the mid-70s from the low 60s."],
      steady: ["Lead times were stable.", "Utilisation was unchanged from the prior quarter."],
      weakening: ["Lead times have returned to pre-pandemic levels and continue to shorten.", "We took underutilisation charges as we reduced wafer starts."],
      mixed: ["Supply of advanced packaging remains tight while mature-node capacity is underused.", "Lead times lengthened for power products and shortened for analog."],
    },
  },
  pricing: {
    covers: "Prices, average selling prices, price increases or erosion, and pricing pressure.",
    direction: "Improving means prices are firming or rising, or pressure is easing. Weakening means prices are falling or pressure is building.",
    examples: {
      improving: ["Average selling prices increased in the high single digits sequentially.", "We implemented price increases across the portfolio."],
      steady: ["Pricing was stable in the quarter.", "Like-for-like pricing was in line with the prior period."],
      weakening: ["Pricing pressure intensified in China.", "Average selling prices declined as competitive conditions increased."],
      mixed: ["DRAM prices rose while NAND prices fell.", "Pricing improved in data center but declined in consumer products."],
    },
  },
  channel: {
    covers: "Distributors, sell-through and sell-in, channel inventory, and sales through the distribution channel.",
    direction: "Improving means the channel is healthier: sell-through rising, distributor orders recovering, channel inventory normalising. Weakening means distributors are destocking more, sell-through is falling, or sales through distribution are declining.",
    examples: {
      improving: ["Distribution sell-through exceeded sell-in for the second quarter.", "Distributor orders recovered from the trough."],
      steady: ["Channel inventory weeks were flat.", "Sales through distribution were in line with last quarter."],
      weakening: ["Distributors reduced inventory more than we expected.", "Sell-through declined sequentially."],
      mixed: ["Channel inventory fell in Asia but rose in the Americas.", "Sell-through improved while distributor revenue declined."],
    },
  },
  guidance: {
    covers: "The outlook management gave for the next quarter or year, and how the quarter came in against the guidance given before.",
    direction:
      "Improving means the guidance picture got better: the quarter beat the guidance range given before, an outlook was raised, or the next quarter is guided clearly above the one just reported (more than about 2% at the midpoint). Weakening means a miss, a lowered outlook, or a next quarter guided clearly below. When the outlook is about flat (within about 2%), a beat or a miss decides; with neither, it is steady. A beat with an outlook clearly down, or a miss with one clearly up, is mixed.",
    examples: {
      improving: ["Revenue exceeded the high end of our guidance range, and we expect similar sales next quarter.", "We are raising our full-year revenue outlook."],
      steady: ["Results were in line with our guidance, and we expect revenue to be approximately flat sequentially.", "We reaffirm our full-year outlook."],
      weakening: ["Revenue came in below the low end of our guidance range.", "We expect revenue to decline 5% to 10% sequentially."],
      mixed: ["Revenue beat our guidance, but we expect a sharp sequential decline next quarter.", "We raised our revenue outlook but lowered our margin outlook."],
    },
  },
  endMarkets: {
    covers: "Which end markets (automotive, industrial, data center, communications, consumer, aerospace and defence, and so on) management called out as strengthening or weakening.",
    direction:
      "Improving means management describes its end markets as, on balance, getting stronger, including signs of improvement it says it is starting to see. Give the direction management emphasises: a strong market called out alongside a softer one mentioned in passing is improving. Mixed only when management itself sets strengthening and weakening markets against each other with similar weight.",
    examples: {
      improving: ["Industrial and automotive both returned to sequential growth.", "Every end market grew sequentially."],
      steady: ["End-market conditions were similar to last quarter.", "Automotive and industrial were both flat."],
      weakening: ["Industrial weakened further and automotive declined.", "Softness spread from consumer into communications."],
      mixed: ["Data center strength was offset by weakness in industrial and automotive.", "Aerospace grew strongly while consumer declined sharply."],
    },
  },
};

/** The rubric as text for the system prompt. */
export function renderRubric(): string {
  return TOPICS.map((t) => {
    const r = RUBRIC[t];
    const ex = (["improving", "steady", "weakening", "mixed"] as const).map((tone) => `  ${tone}: "${r.examples[tone][0]}" / "${r.examples[tone][1]}"`).join("\n");
    return `${t} (${TOPIC_LABELS[t]}): ${r.covers}\n${r.direction}\nExamples:\n${ex}`;
  }).join("\n\n");
}
