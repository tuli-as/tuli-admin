// Small pieces of text built from a business's settings, shared by its pages.

/** " Gratis frakt over 1000 kr." (with a leading space), or "" when the business has no free shipping */
export const freeShippingSentence = (threshold: number | null) => (threshold != null ? ` Gratis frakt over ${threshold} kr.` : "");
