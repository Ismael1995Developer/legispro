// Hook para calcular anos de experiência (server-side compatible)
export function calculateExperience(
  foundingDate: string = "2022-01-01",
): number {
  const founding = new Date(foundingDate);
  const now = new Date();

  let yearsDiff = now.getFullYear() - founding.getFullYear();
  const monthDiff = now.getMonth() - founding.getMonth();

  // Se ainda não chegou o mês de aniversário, subtrai 1 ano
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && now.getDate() < founding.getDate())
  ) {
    yearsDiff--;
  }

  return Math.max(0, yearsDiff);
}

// Função utilitária para formatar experiência
export function formatExperience(
  years: number,
  showPlus: boolean = true,
): string {
  return `${years}${showPlus ? "+" : ""}`;
}

// Função para obter experiência formatada diretamente da data
export function getFormattedExperience(
  foundingDate: string = "2022-01-01",
  showPlus: boolean = true,
): string {
  const years = calculateExperience(foundingDate);
  return formatExperience(years, showPlus);
}
