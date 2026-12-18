import "server-only";
import { cache, type ReactNode } from "react";
import type { Metadata, ResolvingMetadata } from "next";
import { getTenant } from "./context";
import { isSitePreview } from "./preview";
import { siteStatus } from "./site-status";

// Keeps a closed website's content from the visitors (site-status.ts). The layout shows «Kommer snart» or
// «Midlertidig stengt» instead of the page, but Next makes the page anyway and sends its texts along in the page
// data, where they can be read in the source. So every public page is wrapped here, and makes nothing while the
// website is closed. Asked from the same cached register row as the layout (tenantRowTag), so publishing and taking
// down show at once, and the pages stay static. visitors.test.ts checks that no page is forgotten.
//
//   export default visitorPage(Page);
//   export const generateMetadata = visitorMetadata(pageMetadata);

/** Whether this visitor gets «Kommer snart» or «Midlertidig stengt»: everyone, except the owner in the preview before the website is published */
export const closedToVisitor = cache(async (): Promise<boolean> => {
  const status = siteStatus(await getTenant());
  return status === "stengt" || (status === "upublisert" && !(await isSitePreview()));
});

export function visitorPage<A extends unknown[]>(page: (...args: A) => ReactNode | Promise<ReactNode>) {
  return async function VisitorPage(...args: A): Promise<ReactNode> {
    return (await closedToVisitor()) ? null : page(...args);
  };
}

/** The title and description of a page, such as the name of a product. Closed: only the layout's */
export function visitorMetadata<P>(metadata: (props: P, parent: ResolvingMetadata) => Metadata | Promise<Metadata>) {
  return async function generateMetadata(props: P, parent: ResolvingMetadata): Promise<Metadata> {
    return (await closedToVisitor()) ? {} : metadata(props, parent);
  };
}
