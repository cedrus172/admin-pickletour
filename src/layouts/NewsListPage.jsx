/* eslint-disable react/prop-types */
// src/layouts/NewsListPage.jsx — Nhờ AI viết bài mới + 30 bài gần nhất
import { useState } from "react";
import { Link } from "react-router-dom";
import { Alert, Button, TextField } from "dreamspos/ui";
import { Empty, PageTop, Section, SwitchRow, fmtDate } from "dreamspos/kit";
import { useGenerateNewsArticlesMutation, useGetNewsListQuery } from "slices/newsApiSlice";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { LoadError, LoadRows, Thumb, errorText } from "./noidung/parts";

function Composer({ onDone }) {
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(1);
  const [publish, setPublish] = useState(true);
  const [result, setResult] = useState(null);
  const [generateNewsArticles, { isLoading }] = useGenerateNewsArticlesMutation();

  const handleGenerate = async () => {
    setResult(null);
    try {
      const res = await generateNewsArticles({
        topic: topic.trim(),
        count: Number(count) || 1,
        publish,
      }).unwrap();
      const done = res?.generated || 0;
      setResult({
        type: done ? "success" : "warning",
        message: `Đã viết xong ${done} trong ${res?.requested || 0} bài.`,
      });
      await onDone();
    } catch (err) {
      setResult({ type: "error", message: errorText(err, "AI chưa viết được bài. Thử lại sau.") });
    }
  };

  return (
    <Section title="Viết bài mới">
      <div className="ct-form">
        <TextField
          className="ct-8"
          label="Chủ đề"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Ví dụ: cách chọn vợt cho người mới"
          helperText="Để trống thì AI tự chọn chủ đề."
          fullWidth
        />
        <TextField
          className="ct-4"
          label="Số bài (tối đa 5)"
          type="number"
          value={count}
          onChange={(e) => setCount(Math.max(1, Math.min(Number(e.target.value) || 1, 5)))}
          inputProps={{ min: 1, max: 5 }}
          fullWidth
        />
        <SwitchRow
          label="Đăng ngay khi viết xong"
          hint={
            publish
              ? "Bài hiện luôn trên web và app, không qua bước duyệt"
              : "Bài được lưu lại, chưa ai thấy"
          }
          checked={publish}
          onChange={setPublish}
        />
        {result ? <Alert severity={result.type}>{result.message}</Alert> : null}
        <div className="ct-do">
          <Button variant="contained" onClick={handleGenerate} disabled={isLoading}>
            {isLoading ? "AI đang viết…" : "Viết bài"}
          </Button>
        </div>
      </div>
    </Section>
  );
}

function ArticleCard({ a }) {
  return (
    <Link className="nw-card" to={`/news/${a.slug}`}>
      <Thumb src={a.thumbImageUrl || a.heroImageUrl} w="100%" h={150} icon="article" />
      <span className="nw-body">
        <strong>{a.title}</strong>
        <span className="kit-sub">
          {a.sourceName || "Nguồn tổng hợp"}, {fmtDate(a.originalPublishedAt || a.createdAt)}
        </span>
        {a.summary ? <span className="nw-sum">{a.summary}</span> : null}
        {a.tags?.length ? (
          <span className="kit-sub">Từ khoá: {a.tags.slice(0, 3).join(", ")}</span>
        ) : null}
      </span>
    </Link>
  );
}

export default function NewsListPage() {
  const { data, error, refetch } = useGetNewsListQuery(30); // 30 bài mới nhất
  let body;
  if (error && !data) body = <LoadError what="danh sách bài" error={error} onRetry={refetch} />;
  else if (!data) body = <LoadRows rows={3} height={90} />;
  else if (!data.length) {
    body = (
      <Empty
        icon="article"
        title="Chưa có bài nào được đăng"
        text="Nhờ AI viết bài đầu tiên ở khung phía trên."
      />
    );
  } else {
    body = (
      <div className="nw-grid">
        {data.map((a) => (
          <ArticleCard key={a.slug} a={a} />
        ))}
      </div>
    );
  }
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Nhờ AI viết bài cho mục tin tức. Bên dưới là 30 bài đăng gần nhất, gồm cả bài hệ thống tự lấy về." />
      <div className="kit-stack">
        <Composer onDone={refetch} />
        <Section flush title="Bài đã đăng gần đây">
          {body}
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
