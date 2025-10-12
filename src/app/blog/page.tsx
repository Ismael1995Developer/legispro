import { Metadata } from "next";
import { getAllPosts } from "@/lib/mdx";
import { generateSEOMetadata } from "@/components/SEO";
import { blogCategories } from "@/data/blogCategories";
import BlogClient from "./BlogClient";

export const metadata: Metadata = generateSEOMetadata({
  title: "Blog - Artigos e Notícias | Dra. Karine Paulino",
  description:
    "Acompanhe artigos jurídicos, notícias e atualizações sobre Direito do Trabalho, Família e Criminal. Conteúdo especializado e atualizado pela Dra. Karine Paulino.",
  keywords: [
    "blog jurídico",
    "artigos direito",
    "notícias jurídicas",
    "direito trabalhista",
    "direito família",
    "direito criminal",
    "advogada",
    "Karine Paulino",
    "artigos advocacia",
  ],
  canonical: "/blog",
});

export default function BlogPage() {
  const allPosts = getAllPosts();

  return <BlogClient posts={allPosts} categories={blogCategories} />;
}
