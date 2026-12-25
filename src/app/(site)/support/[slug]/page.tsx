import { Article, articleMetadata } from "@/components/article";

export const generateMetadata = articleMetadata("help");
export default function HelpArticle({ params }: { params: Promise<{ slug: string }> }) {
  return <Article params={params} type="help" back={{ href: "/support", label: "Help Center" }} />;
}
