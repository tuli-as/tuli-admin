import type { PriceGroup, TreatmentDetail } from "@/lib/treatment-types";

// Made-up content for a simulated business (npm run sim -- fill sim-…), so the website, the shop and the admin have
// something in them during development. Nothing here is a real product, brand, price or customer.

export const brands = [
  { slug: "eksempelmerket", name: "Eksempelmerket", description: "Et oppdiktet merke, til utvikling og testing." },
  { slug: "det-andre-merket", name: "Det andre merket", description: "Enda et oppdiktet merke." },
];

export const categories = [
  { slug: "rens", name: "Rens", parentCategory: "Ansikt", position: 0 },
  { slug: "kremer", name: "Kremer", parentCategory: "Ansikt", position: 1 },
  { slug: "solkrem", name: "Solkrem", parentCategory: "Ansikt", position: 2 },
  { slug: "hender", name: "Hender", parentCategory: "Kropp", position: 3 },
  { slug: "gavesett", name: "Gavesett", parentCategory: "", position: 4 },
];

interface ExampleProduct {
  slug: string;
  name: string;
  shortDescription: string;
  description: string;
  priceOre: number;
  compareAtPriceOre?: number;
  categorySlug: string;
  brandSlug: string;
  howToUse?: string;
  inStock?: boolean;
  /** Units in stock; left out = not tracked */
  stock?: number;
  featured?: boolean;
  weightGrams?: number;
  variants?: { name: string; priceOre: number; stock?: number }[];
}

/** One of each kind the shop can show: on sale, few left, sold out, with sizes, without a picture */
export const products: ExampleProduct[] = [
  { slug: "mild-rens", name: "Mild rens", shortDescription: "En mild rens til hver dag.", description: "Størrelse: 200 ml\n\nEn mild rens uten parfyme.", priceOre: 24900, categorySlug: "rens", brandSlug: "eksempelmerket", howToUse: "Fordel på fuktig hud og skyll av.", stock: 40, featured: true, weightGrams: 250 },
  { slug: "rensende-skum", name: "Rensende skum", shortDescription: "Lett skum til morgenrutinen.", description: "Størrelse: 150 ml\n\nEt lett skum som skylles av med vann.", priceOre: 27900, compareAtPriceOre: 34900, categorySlug: "rens", brandSlug: "det-andre-merket", stock: 12, weightGrams: 200 },
  { slug: "dagkrem", name: "Dagkrem", shortDescription: "Lett krem til dagen.", description: "Størrelse: 50 ml\n\nEn lett krem som passer under sminke.", priceOre: 39900, categorySlug: "kremer", brandSlug: "eksempelmerket", stock: 25, featured: true, weightGrams: 120 },
  { slug: "nattkrem", name: "Nattkrem", shortDescription: "Fyldig krem til natten.", description: "Størrelse: 50 ml\n\nEn fyldig krem til kvelden.", priceOre: 44900, categorySlug: "kremer", brandSlug: "eksempelmerket", stock: 2, weightGrams: 130 },
  { slug: "solkrem-ansikt", name: "Solkrem til ansiktet", shortDescription: "Solkrem i tube.", description: "Størrelse: 50 ml\n\nEn solkrem som trekker raskt inn.", priceOre: 32900, categorySlug: "solkrem", brandSlug: "det-andre-merket", inStock: false, stock: 0, weightGrams: 90 },
  {
    slug: "handkrem",
    name: "Håndkrem",
    shortDescription: "Finnes i to størrelser.",
    description: "En håndkrem til vesken eller nattbordet.",
    priceOre: 9900,
    categorySlug: "hender",
    brandSlug: "det-andre-merket",
    weightGrams: 80,
    variants: [
      { name: "30 ml", priceOre: 9900, stock: 30 },
      { name: "75 ml", priceOre: 18900, stock: 15 },
    ],
  },
  { slug: "gavesett-liten", name: "Lite gavesett", shortDescription: "Rens og krem i eske.", description: "Mild rens og dagkrem i gaveeske.", priceOre: 59900, categorySlug: "gavesett", brandSlug: "eksempelmerket", stock: 8, featured: true, weightGrams: 450 },
];

export const treatmentCategories = [
  { slug: "ansikt", name: "Ansiktsbehandlinger", shortName: "Ansikt", intro: "Behandlinger for ansiktet, tilpasset deg.", position: 0 },
  { slug: "kropp", name: "Kroppsbehandlinger", shortName: "Kropp", intro: "Tid til å slappe av.", position: 1 },
];

interface ExampleTreatment {
  slug: string;
  categorySlug: string;
  name: string;
  description: string;
  duration: string;
  note?: string;
  prices: PriceGroup[];
  detail?: TreatmentDetail;
}

export const treatments: ExampleTreatment[] = [
  {
    slug: "ansiktsbehandling",
    categorySlug: "ansikt",
    name: "Ansiktsbehandling",
    description: "Rens, peeling, maske og krem.",
    duration: "60 min",
    note: "Si fra om allergier når du bestiller.",
    prices: [{ items: [{ label: "Vanlig", price: 890 }, { label: "Med massasje", price: 1190 }] }],
    detail: {
      lead: "En rolig time der huden blir renset og pleiet.",
      facts: { duration: "60 min", sessions: "1 behandling" },
      benefits: ["Ren hud", "En pause i hverdagen"],
      sections: [
        { title: "Før behandling", paragraphs: ["Kom gjerne uten sminke."] },
        { title: "Under behandling", paragraphs: ["Vi renser huden, legger en maske og avslutter med krem."] },
        { title: "Etter behandling", paragraphs: ["Du kan gå rett tilbake til det du holdt på med."] },
      ],
    },
  },
  { slug: "kort-ansiktsbehandling", categorySlug: "ansikt", name: "Kort ansiktsbehandling", description: "Rens og krem på en halvtime.", duration: "30 min", prices: [{ items: [{ label: "Per behandling", price: 490 }] }] },
  { slug: "ryggmassasje", categorySlug: "kropp", name: "Ryggmassasje", description: "Rolig massasje av rygg og nakke.", duration: "30–60 min", prices: [{ items: [{ label: "30 min", price: 590 }, { label: "60 min", price: 990 }] }] },
  { slug: "handpleie", categorySlug: "kropp", name: "Håndpleie", description: "Filing, peeling og krem.", duration: "45 min", prices: [{ items: [{ label: "Uten lakk", price: 450, from: true }] }] },
];

export const articles = [
  { slug: "slik-bruker-du-eksempelet", title: "Slik bruker du eksempelet", excerpt: "En kort artikkel, så bloggen ikke er tom.", body: "<p>Denne artikkelen er oppdiktet og finnes bare i utvikling.</p><h2>Prøv selv</h2><p>Endre den i admin, under Blogg.</p>", author: "Eksempelbedriften" },
];

/** Contact details on the website. No phone number: an invented one may belong to somebody. */
export const contact = {
  address: "Eksempelveien 1, 0001 Oslo",
  openingHours: [
    { days: "Man–fre", hours: "09:00–17:00", schema: "Mo-Fr 09:00-17:00" },
    { days: "Lørdag", hours: "10:00–14:00", schema: "Sa 10:00-14:00" },
  ],
  shipping: { freeThreshold: 800, cost: 79, pickupLabel: "Hentes hos oss" },
};
