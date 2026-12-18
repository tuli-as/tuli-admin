import type { ArticleRow } from "../../api/articles";
import type { ArticleFormValues } from "./ArticleForm";

const osloDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(d);

export function articleToForm(a: ArticleRow): ArticleFormValues {
  return {
    id: a.id,
    slug: a.slug,
    title: a.title,
    excerpt: a.excerpt,
    body: a.body,
    image: a.image,
    author: a.author,
    published: a.published,
    publishedAt: a.publishedAt ? osloDate(a.publishedAt) : "",
    slugLocked: a.publishedAt != null && a.published,
    seoTitle: a.seoTitle,
    seoDescription: a.seoDescription,
  };
}

export const emptyArticle = (author = ""): ArticleFormValues => ({
  slug: "",
  title: "",
  excerpt: "",
  body: "",
  image: "",
  author,
  published: false,
  publishedAt: "",
  slugLocked: false,
  seoTitle: "",
  seoDescription: "",
});
