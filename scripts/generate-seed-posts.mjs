// Gera prisma/seed-posts.json a partir dos artigos .mdx em src/content/posts.
// Rodar manualmente quando quiser atualizar o conteúdo inicial do blog:
//   node scripts/generate-seed-posts.mjs
import fs from "fs";
import path from "path";
import matter from "gray-matter";

const dir = path.join(process.cwd(), "src/content/posts");
const out = path.join(process.cwd(), "prisma/seed-posts.json");

function readTime(md) {
  const words = md.trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min`;
}

const posts = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".mdx"))
  .map((file) => {
    const slug = file.replace(/\.mdx$/, "");
    const { data, content } = matter(
      fs.readFileSync(path.join(dir, file), "utf8"),
    );
    return {
      slug,
      title: data.title || slug,
      excerpt: data.excerpt || "",
      content,
      coverImage: data.image || null,
      category: data.category || "Atendimento Jurídico E Consultas",
      tags: Array.isArray(data.tags) ? data.tags : [],
      featured: Boolean(data.featured),
      readTime: data.readTime || readTime(content),
      publishedAt: data.date ? new Date(data.date).toISOString() : null,
    };
  });

fs.writeFileSync(out, JSON.stringify(posts, null, 2), "utf8");
console.log(`✅ ${posts.length} posts -> ${out}`);
