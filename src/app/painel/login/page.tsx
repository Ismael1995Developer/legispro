import { hasOrphanSupportFlag } from "@/lib/auth";
import { leadforgeSocialVias } from "@/lib/platform/leadforge-entry";
import LoginForm from "./LoginForm";

/** A página em si é servidor: só ela lê o cookie. O formulário, no cliente,
 * chama o logout quando a marca de suporte ficou órfã — Server Component não
 * pode apagar cookie. */
export default async function PainelLoginPage() {
  const clearOrphanSupport = await hasOrphanSupportFlag();
  return (
    <LoginForm
      clearOrphanSupport={clearOrphanSupport}
      // Feature-076.8: só provedor oferecido vira botão (padrão: nenhum).
      socialVias={leadforgeSocialVias()}
    />
  );
}
