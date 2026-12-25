import type { MetadataRoute } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { articles, pages } from "@/db/schema";
import { siteUrl } from "@/lib/auth";
import { getServices } from "@/lib/services/platform";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [base, services, posts, policies] = await Promise.all([siteUrl(), getServices(), db.select().from(articles).where(eq(articles.published, true)), db.select().from(pages)]);
  return [
    ...["", "/services", "/calculator", "/track", "/coverage", "/business", "/about", "/contact", "/faq", "/support", "/journal"].map((path) => ({ url: `${base}${path}` })),
    ...services.map((service) => ({ url: `${base}/services/${service.slug}` })),
    ...posts.map((post) => ({ url: `${base}/${post.type === "help" ? "support" : "journal"}/${post.slug}`, lastModified: post.createdAt })),
    ...policies.map((page) => ({ url: `${base}/policies/${page.slug}`, lastModified: page.updatedAt })),
  ];
}
