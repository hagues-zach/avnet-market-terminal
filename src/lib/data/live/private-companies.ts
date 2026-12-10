// Competitors and suppliers whose filings the terminal doesn't read: private,
// held inside a larger group that doesn't report them on their own, or listed on
// an exchange whose filings aren't read yet (Tokyo, Frankfurt, Oslo, Zurich).
// They have a profile and a row in the company directory, but no place in the
// earnings build, so nothing that reads COMPANIES (rollups, earnings, decks,
// briefs) sees them. Pure data.

export interface PrivateCompany {
  slug: string;
  name: string;
  hq: string;
  /** How it relates to Avnet; a competitor when absent. */
  role?: "competitor" | "supplier";
  /** Who owns it, in a phrase; the owner's profile when it has one. */
  owner: string;
  ownerSlug?: string;
  /** Where its shares trade, when they do: "Tokyo (6723)". Its filings aren't read yet. */
  listing?: string;
  /** The Filings fact when the default (listing, or "None; private") would mislead. */
  filings?: string;
  summary: string;
  /** The distributor's slug in the line-card tracker (src/lib/line-cards/model.ts). */
  lineCard?: string;
  /** Annual sales from a published ranking, in dollars, when one exists. */
  sales?: { value: number; year: number; note?: string; source: string; url: string };
}

const ECIA_2025 = {
  source: "ECIA Top 50 Global Authorized Distributors Report 2025 (Electronics Sourcing North America, September 2025)",
  url: "https://ecia.memberclicks.net/assets/workplace/ESNA%20Sep25%20p32_60%20Top%2050%20Global%20Report%20no%20Ads.pdf",
};

export const PRIVATE_COMPANIES: PrivateCompany[] = [
  {
    slug: "tti",
    name: "TTI",
    hq: "Fort Worth, Texas",
    owner: "Berkshire Hathaway",
    summary: "Specialist distributor of passives, interconnect and electromechanical parts. Owns Mouser, Sager, RFMW and Symmetry.",
    lineCard: "tti",
    sales: { value: 7_860_000_000, year: 2024, note: "Includes Mouser, Sager, RFMW and Symmetry", ...ECIA_2025 },
  },
  {
    slug: "mouser",
    name: "Mouser",
    hq: "Mansfield, Texas",
    owner: "TTI (Berkshire Hathaway)",
    ownerSlug: "tti",
    summary: "High-service catalog distributor focused on new product introductions and design engineers.",
    lineCard: "mouser",
  },
  {
    slug: "digikey",
    name: "DigiKey",
    hq: "Thief River Falls, Minnesota",
    owner: "Privately held",
    summary: "High-service catalog distributor selling to engineers and small buyers, mostly online.",
    lineCard: "digikey",
    sales: { value: 3_500_000_000, year: 2024, ...ECIA_2025 },
  },
  {
    slug: "future",
    name: "Future Electronics",
    hq: "Montreal, Canada",
    owner: "WT Microelectronics",
    ownerSlug: "wt-micro",
    summary: "Broadline distributor with a strong Americas business. WT Microelectronics bought it in 2024, so its results now sit inside WT's.",
    lineCard: "future",
    sales: { value: 4_750_000_000, year: 2024, ...ECIA_2025 },
  },

  // Suppliers, alphabetical. Brands now inside a listed company point at its profile.
  {
    slug: "ams-osram",
    name: "ams-OSRAM",
    hq: "Premstätten, Austria, and Munich",
    role: "supplier",
    owner: "Publicly listed",
    listing: "SIX Swiss Exchange (AMS)",
    summary: "Optical sensors, LEDs and lasers for automotive, industrial and consumer devices.",
  },
  {
    slug: "bourns",
    name: "Bourns",
    hq: "Riverside, California",
    role: "supplier",
    owner: "Privately held, family-owned",
    summary: "Circuit protection, resistors, magnetics and sensors.",
  },
  {
    slug: "glenair",
    name: "Glenair",
    hq: "Glendale, California",
    role: "supplier",
    owner: "Privately held, family-owned",
    summary: "Rugged connectors, cable assemblies and backshells, mostly for aerospace and defense.",
  },
  {
    slug: "infineon",
    name: "Infineon",
    hq: "Neubiberg, Germany",
    role: "supplier",
    owner: "Publicly listed",
    listing: "Frankfurt (IFX)",
    summary:
      "The largest maker of power semiconductors and automotive chips; also microcontrollers, sensors and security chips. Reports under IFRS in euros, with a fiscal year to September.",
  },
  {
    slug: "issi",
    name: "ISSI",
    hq: "Milpitas, California",
    role: "supplier",
    owner: "A Chinese investor group; private since 2015",
    summary: "Specialty DRAM, SRAM and NOR flash for automotive, industrial and communications customers that need long-lived parts.",
  },
  {
    slug: "kemet",
    name: "KEMET",
    hq: "Fort Lauderdale, Florida",
    role: "supplier",
    owner: "Yageo",
    ownerSlug: "yageo",
    filings: "Reported inside Yageo's",
    summary: "Tantalum, ceramic and film capacitors and magnetics. Yageo bought it in 2020, so its results sit inside Yageo's.",
  },
  {
    slug: "kingston",
    name: "Kingston",
    hq: "Fountain Valley, California",
    role: "supplier",
    owner: "Privately held",
    summary: "Memory modules, SSDs and flash cards built on other makers' DRAM and NAND.",
  },
  {
    slug: "kioxia",
    name: "Kioxia",
    hq: "Tokyo, Japan",
    role: "supplier",
    owner: "Publicly listed",
    listing: "Tokyo (285A)",
    summary: "NAND flash and SSDs. The former Toshiba Memory, listed in December 2024.",
  },
  {
    slug: "kontron",
    name: "Kontron",
    hq: "Linz, Austria",
    role: "supplier",
    owner: "Publicly listed",
    listing: "Frankfurt (KTN)",
    summary: "Embedded computers, boards and IoT software for industrial, rail and communications customers.",
  },
  {
    slug: "kyocera-avx",
    name: "KYOCERA AVX",
    hq: "Fountain Inn, South Carolina",
    role: "supplier",
    owner: "Kyocera",
    filings: "Reported inside Kyocera's (Tokyo: 6971), which aren't read yet",
    summary: "Capacitors and other passives, connectors and antennas. Kyocera took full ownership in 2020.",
  },
  {
    slug: "molex",
    name: "Molex",
    hq: "Lisle, Illinois",
    role: "supplier",
    owner: "Koch Industries (private)",
    summary: "Connectors, cable assemblies and antennas for data center, automotive, industrial and medical markets. Koch Industries took it private in 2013.",
  },
  {
    slug: "murata",
    name: "Murata",
    hq: "Kyoto, Japan",
    role: "supplier",
    owner: "Publicly listed",
    listing: "Tokyo (6981)",
    summary: "The largest maker of multilayer ceramic capacitors; also RF modules, inductors and sensors.",
  },
  {
    slug: "nexperia",
    name: "Nexperia",
    hq: "Nijmegen, Netherlands",
    role: "supplier",
    owner: "Wingtech Technology",
    filings: "Reported inside Wingtech's (Shanghai: 600745), which aren't read",
    summary:
      "High-volume discretes, logic and power MOSFETs, mostly for automotive. A Dutch court suspended its Chinese owner's control in October 2025, and its Dutch and Chinese operations have since split in practice.",
  },
  {
    slug: "nokia",
    name: "Nokia",
    hq: "Espoo, Finland",
    role: "supplier",
    owner: "Publicly listed",
    listing: "Helsinki and New York (NOK)",
    filings: "20-F under IFRS, in euros; not read yet",
    summary: "Network infrastructure, including the optical networking business it gained by buying Infinera in 2025.",
  },
  {
    slug: "nordic",
    name: "Nordic Semiconductor",
    hq: "Trondheim, Norway",
    role: "supplier",
    owner: "Publicly listed",
    listing: "Oslo (NOD)",
    summary: "Bluetooth Low Energy, Wi-Fi and cellular IoT chips.",
  },
  {
    slug: "panasonic",
    name: "Panasonic",
    hq: "Kadoma, Osaka, Japan",
    role: "supplier",
    owner: "Publicly listed",
    listing: "Tokyo (6752)",
    summary: "Capacitors, relays, sensors and other industrial devices, inside a wider electronics group.",
  },
  {
    slug: "qorvo",
    name: "Qorvo",
    hq: "Greensboro, North Carolina",
    role: "supplier",
    owner: "Skyworks",
    ownerSlug: "skyworks",
    filings: "Reported inside Skyworks'",
    summary: "RF filters, front-end modules and power chips. Skyworks bought it in October 2026, so its results now sit inside Skyworks'.",
  },
  {
    slug: "renesas",
    name: "Renesas",
    hq: "Tokyo, Japan",
    role: "supplier",
    owner: "Publicly listed",
    listing: "Tokyo (6723)",
    summary:
      "A leading microcontroller maker, especially in automotive; also analog, power and timing chips from its Intersil, IDT and Dialog purchases. Reports under IFRS in yen.",
  },
  {
    slug: "samtec",
    name: "Samtec",
    hq: "New Albany, Indiana",
    role: "supplier",
    owner: "Privately held, family-owned",
    summary: "High-speed board-to-board connectors, cable assemblies and optics.",
  },
  {
    slug: "synqor",
    name: "SynQor",
    hq: "Boxborough, Massachusetts",
    role: "supplier",
    owner: "Privately held",
    summary: "Power converters and filters for military, rail, industrial and communications equipment.",
  },
  {
    slug: "taiyo-yuden",
    name: "Taiyo Yuden",
    hq: "Tokyo, Japan",
    role: "supplier",
    owner: "Publicly listed",
    listing: "Tokyo (6976)",
    summary: "Multilayer ceramic capacitors, inductors and other passives.",
  },
  {
    slug: "tdk",
    name: "TDK",
    hq: "Tokyo, Japan",
    role: "supplier",
    owner: "Publicly listed",
    listing: "Tokyo (6762)",
    summary: "Passive components, sensors (including InvenSense and Micronas) and batteries.",
  },
  {
    slug: "toshiba",
    name: "Toshiba",
    hq: "Tokyo, Japan",
    role: "supplier",
    owner: "Japan Industrial Partners consortium; private since December 2023",
    summary: "Power semiconductors, discretes and hard drives, inside a wider industrial group.",
  },
  {
    slug: "vast-data",
    name: "VAST Data",
    hq: "New York, New York",
    role: "supplier",
    owner: "Privately held, venture-backed",
    summary: "Storage and data-platform software for AI clusters, sold with partners' hardware.",
  },
  {
    slug: "xilinx",
    name: "Xilinx",
    hq: "San Jose, California",
    role: "supplier",
    owner: "AMD",
    ownerSlug: "amd",
    filings: "Reported inside AMD's",
    summary: "FPGAs and adaptive SoCs. AMD bought it in 2022, so its results sit inside AMD's, mostly in the Embedded segment.",
  },
];

/** How a company without read filings relates to Avnet. */
export const privateRole = (c: PrivateCompany) => c.role ?? "competitor";

/** The Filings fact for its profile and slide. */
export const privateFilings = (c: PrivateCompany) => c.filings ?? (c.listing ? `Listed in ${c.listing}; not read yet` : "None; private");

/** A brand inside another company, whose results are inside its owner's: one with an owner profile, or one whose `filings` say so. */
export const isOwned = (c: PrivateCompany) => !c.listing && (c.ownerSlug !== undefined || c.filings !== undefined);

/** The directory's Group cell: why there are no figures. */
export const privateGroup = (c: PrivateCompany) => (c.listing ? "Listed; filings not read yet" : isOwned(c) ? `Owned by ${c.owner}` : "Private");

/** The ones playing a role, or all of them. */
export const privateOfRole = (role: string) =>
  PRIVATE_COMPANIES.filter((c) => role === "all" || privateRole(c) === role);
