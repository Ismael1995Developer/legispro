import ProfileForm from "@/components/painel/ProfileForm";
import BirthDateProfileField from "@/components/painel/BirthDateProfileField";

export const dynamic = "force-dynamic";

export default function PerfilPage() {
  return (
    <>
      <ProfileForm />
      <BirthDateProfileField />
    </>
  );
}
