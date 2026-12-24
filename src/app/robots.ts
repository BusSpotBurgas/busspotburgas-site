import type { MetadataRoute } from "next";

const base = process.env.URL ?? "https://busspotburgas.netlify.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/*/admin", "/*/me", "/*/messages", "/*/settings", "/*/notifications", "/api/", "/auth/"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
