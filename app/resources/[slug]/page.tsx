import type { Metadata } from "next";
import { DOCUMENT_CATEGORIES } from "@/app/data/clubData";
import ResourceDetailClient from "./ResourceDetailClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = DOCUMENT_CATEGORIES.find((item) => item.id === slug);
  if (!category) {
    return { title: "Không tìm thấy tài liệu | CLB o365 - HUST" };
  }

  const url = `/resources/${slug}`;
  return {
    title: `${category.title} | CLB o365 - HUST`,
    description: category.description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      siteName: "CLB o365 - HUST",
      locale: "vi_VN",
      url,
      title: category.title,
      description: category.description,
      // Child openGraph replaces the root one, so point at the default card.
      images: ["/opengraph-image"],
    },
  };
}

export default async function DocumentDetailPage({ params }: PageProps) {
  const { slug } = await params;
  return <ResourceDetailClient slug={slug} />;
}
