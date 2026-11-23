import { SkeletonPage } from "@/components/ui/Loading";

/** Feature-046.1: formato da tela enquanto o servidor responde. */
export default function Loading() {
  return <SkeletonPage variant="agenda" label="Carregando a agenda" />;
}
