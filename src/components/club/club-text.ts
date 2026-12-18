// What a member of the customer club gets, from what the business has switched on (simulering
// 2026-11-29, V12: a solarium's club promised offers by e-mail with the newsletter off, and bonus on a
// shop it does not have). For businesses that chose their trade at sign-up; those set up by Tuli keep their own.

export interface ClubOn {
  /** Bonus is on and there is a shop to earn it in */
  bonus: boolean;
  /** The newsletter is on: members get offers by e-mail */
  newsletter: boolean;
}

/** «Gratis. Bonus på det du handler i nettbutikken og tilbud på e-post. Du kan melde deg ut når du vil.» */
export function clubPromise({ bonus, newsletter }: ClubOn): string {
  const parts = [bonus && "bonus på det du handler i nettbutikken", newsletter && "tilbud og nyheter på e-post"].filter((x) => x !== false);
  const gets = parts.length ? ` ${parts.join(" og ").replace(/^./, (c) => c.toUpperCase())}.` : "";
  return `Gratis.${gets} Du kan melde deg ut når du vil.`;
}
