import type { ReactNode } from "react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { LocalizedContent } from "@/components/localized-text";
import { getUser } from "@/lib/auth";
import { homeFor } from "@/lib/home";
import { getServices } from "@/lib/services/platform";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const [user, services] = await Promise.all([getUser(), getServices()]);
  return (
    <div className="flex min-h-dvh flex-col">
      <Header
        services={services.map((service) => ({ href: `/services/${service.slug}`, label: service.name }))}
        account={user ? { label: user.role === "customer" ? "My dashboard" : "Workspace", href: homeFor(user) } : null}
      />
      <main id="main"><LocalizedContent>{children}</LocalizedContent></main>
      <Footer />
    </div>
  );
}
