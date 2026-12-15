import type { Metadata } from "next";
import { getPublishedPosts } from "@/app/lib/postsServer";
import BlogArchiveClient from "./BlogArchiveClient";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Blog & Devlog | CLB o365 - HUST",
  description:
    "Bài viết, devlog và chia sẻ từ CLB o365 - Đại học Bách khoa Hà Nội về Microsoft 365, kỹ năng số và hoạt động câu lạc bộ.",
  alternates: { canonical: "/blog" },
  openGraph: {
    type: "website",
    siteName: "CLB o365 - HUST",
    locale: "vi_VN",
    url: "/blog",
    title: "Blog & Devlog | CLB o365 - HUST",
    description:
      "Bài viết, devlog và chia sẻ từ CLB o365 - Đại học Bách khoa Hà Nội về Microsoft 365, kỹ năng số và hoạt động câu lạc bộ.",
    images: ["/opengraph-image"],
  },
};

export default async function BlogArchivePage() {
  const posts = await getPublishedPosts();
  return <BlogArchiveClient initialPosts={posts} />;
}
