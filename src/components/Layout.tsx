import Header from "./Header";
import Footer from "./Footer";
import CookieBanner from "./CookieBanner";
import DebugERPUrl from "./DebugERPUrl";

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  return (
    <div className="flex flex-col">
      <Header />
      <main id="main-content" aria-label="Conteúdo principal do site">
        {children}
      </main>
      <Footer />
      {/* Overlays/Popups dentro de um landmark */}
      <aside aria-label="Pop-ups e avisos do site">
        <div id="overlay-root" />
        <CookieBanner />
        <DebugERPUrl />
      </aside>
    </div>
  );
}
