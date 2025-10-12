export interface BlogCategory {
  id: string;
  name: string;
  description: string;
  color: string;
  slug: string;
}

export const blogCategories: BlogCategory[] = [
  {
    id: "todos",
    name: "Todos",
    description: "Todos os artigos do blog",
    color: "bg-gray-800",
    slug: "todos",
  },
  {
    id: "atendimento-juridico",
    name: "Atendimento Jurídico E Consultas",
    description: "Artigos sobre consultas jurídicas e atendimento",
    color: "bg-gray-800",
    slug: "atendimento-juridico",
  },
  {
    id: "crimes-defesa",
    name: "Crimes E Defesa",
    description: "Artigos sobre direito penal e defesa criminal",
    color: "bg-gray-800",
    slug: "crimes-defesa",
  },
  {
    id: "direitos-mulheres",
    name: "Direitos Das Mulheres",
    description: "Artigos sobre direitos específicos das mulheres",
    color: "bg-gray-800",
    slug: "direitos-mulheres",
  },
  {
    id: "direitos-cidadao",
    name: "Direitos Do Cidadão",
    description: "Artigos sobre direitos fundamentais do cidadão",
    color: "bg-gray-800",
    slug: "direitos-cidadao",
  },
  {
    id: "direitos-trabalhador",
    name: "Direitos Do Trabalhador",
    description: "Artigos sobre direitos trabalhistas",
    color: "bg-gray-800",
    slug: "direitos-trabalhador",
  },
];

export function getCategoryById(id: string): BlogCategory | undefined {
  return blogCategories.find((category) => category.id === id);
}

export function getCategoryBySlug(slug: string): BlogCategory | undefined {
  return blogCategories.find((category) => category.slug === slug);
}
