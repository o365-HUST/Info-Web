import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getPublishedPostById,
  getPublishedPosts,
  getRelatedPostsFromList,
} from "@/app/lib/postsServer";
import BlogPostView from "./BlogPostView";

interface PostPageProps {
  params: Promise<{ id: string }>;
}

export const revalidate = 60;

export async function generateMetadata({
  params,
}: PostPageProps): Promise<Metadata> {
  const { id } = await params;
  const post = await getPublishedPostById(id);
  if (!post) {
    return { title: "Không tìm thấy bài viết | CLB o365 - HUST" };
  }
  const url = `/blog/${post.id}`;
  return {
    title: `${post.title} | CLB o365 - HUST`,
    description: post.excerpt,
    alternates: { canonical: url },
    openGraph: {
      // openGraph is replaced (not merged) from the root layout, so the
      // site-wide fields must be repeated here.
      type: "article",
      siteName: "CLB o365 - HUST",
      locale: "vi_VN",
      url,
      title: post.title,
      description: post.excerpt,
      // Posts without a cover fall back to the default share card.
      images: [post.thumbnail || "/opengraph-image"],
    },
  };
}

export default async function SinglePostPage({ params }: PostPageProps) {
  const { id } = await params;
  const post = await getPublishedPostById(id);
  if (!post) notFound();

  const allPosts = await getPublishedPosts();
  const relatedPosts = getRelatedPostsFromList(allPosts, post.id, post.tag, 3);

  return <BlogPostView post={post} relatedPosts={relatedPosts} />;
}
