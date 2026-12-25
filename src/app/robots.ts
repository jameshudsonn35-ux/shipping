import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/auth";

export default async function robots(): Promise<MetadataRoute.Robots> {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/admin", "/courier", "/pay/", "/documents/", "/track/", "/api/"] }, sitemap: `${await siteUrl()}/sitemap.xml` };
}
