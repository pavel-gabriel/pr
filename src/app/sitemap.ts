import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

const ROUTES: { path: string; changeFrequency: "weekly" | "monthly" | "yearly"; priority: number }[] = [
  { path: "", changeFrequency: "weekly", priority: 1 },
  { path: "/servicii", changeFrequency: "monthly", priority: 0.8 },
  { path: "/servicii/seo", changeFrequency: "monthly", priority: 0.7 },
  { path: "/servicii/social-media", changeFrequency: "monthly", priority: 0.7 },
  { path: "/servicii/marketing-digital", changeFrequency: "monthly", priority: 0.7 },
  { path: "/preturi", changeFrequency: "monthly", priority: 0.8 },
  { path: "/seo", changeFrequency: "monthly", priority: 0.8 },
  { path: "/despre", changeFrequency: "yearly", priority: 0.5 },
  { path: "/contact", changeFrequency: "yearly", priority: 0.6 },
  { path: "/termeni", changeFrequency: "yearly", priority: 0.2 },
  { path: "/confidentialitate", changeFrequency: "yearly", priority: 0.2 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return ROUTES.map((r) => ({
    url: `${base}${r.path}`,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));
}
