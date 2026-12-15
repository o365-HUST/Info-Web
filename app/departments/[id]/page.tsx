import type { Metadata } from "next";
import { getDepartmentByIdOrSlug } from "@/app/data/clubData";
import DepartmentDetailClient from "./DepartmentDetailClient";

interface DepartmentPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: DepartmentPageProps): Promise<Metadata> {
  const { id } = await params;
  const dept = getDepartmentByIdOrSlug(id);
  if (!dept) {
    return { title: "Không tìm thấy ban | CLB o365 - HUST" };
  }

  const url = `/departments/${dept.id}`;
  const description = dept.description || dept.fullDescription;
  return {
    title: `${dept.name} | CLB o365 - HUST`,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      siteName: "CLB o365 - HUST",
      locale: "vi_VN",
      url,
      title: `${dept.name} | CLB o365 - HUST`,
      description,
      images: dept.image ? [{ url: dept.image, alt: dept.name }] : undefined,
    },
  };
}

export default async function DepartmentDetailPage({
  params,
}: DepartmentPageProps) {
  const { id } = await params;
  return <DepartmentDetailClient id={id} />;
}
