import { Article, articleMetadata } from "@/components/article";

export const generateMetadata = articleMetadata("journal");
export default function JournalArticle({ params }: { params: Promise<{ slug: string }> }) {
  return <Article params={params} type="journal" back={{ href: "/journal", label: "Journal" }} />;
}
