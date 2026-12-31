// src/layouts/NewsDetailPage.jsx — Xem một bài tin tức
import { useParams } from "react-router-dom";
import { PageTop, Section, fmtDateTime } from "dreamspos/kit";
import { useGetNewsBySlugQuery } from "slices/newsApiSlice";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { LoadError, LoadRows } from "./noidung/parts";

export default function NewsDetailPage() {
  const { slug } = useParams();
  const { data: article, isLoading, error, refetch } = useGetNewsBySlugQuery(slug);

  let body;
  if (isLoading) body = <LoadRows rows={6} />;
  else if (error || !article) body = <LoadError what="bài viết" error={error} onRetry={refetch} />;
  else {
    body = (
      <div className="nw-article">
        {article.heroImageUrl ? <img src={article.heroImageUrl} alt="" /> : null}
        {article.tags?.length ? (
          <p className="kit-sub">Từ khoá: {article.tags.join(", ")}</p>
        ) : null}
        {/* Nội dung đã được máy chủ làm sạch */}
        <div
          className="news-article-content"
          dangerouslySetInnerHTML={{ __html: article.contentHtml || "" }}
        />
        {article.sourceUrl ? (
          <p>
            <a className="ct-link" href={article.sourceUrl} target="_blank" rel="noopener noreferrer">
              Đọc bài trên trang gốc
            </a>
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        title={article?.title}
        desc={
          article
            ? `${article.sourceName || "Nguồn tổng hợp"}, ${fmtDateTime(
                article.originalPublishedAt || article.createdAt
              )}`
            : undefined
        }
        back="/news"
      />
      <div>
        <Section flush className="ct-flat">
          {body}
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
