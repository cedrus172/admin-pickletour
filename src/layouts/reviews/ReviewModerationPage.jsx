// layouts/reviews/ReviewModerationPage.jsx
// Kiểm duyệt đánh giá giải đấu và sân
import { useState } from "react";
import { toast } from "react-toastify";

import { Button, Rating } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  PageTop,
  Section,
  Segments,
  Tag,
  confirmDialog,
  fmtDateTime,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useAdminListReviewsQuery,
  useAdminSetReviewHiddenMutation,
} from "slices/reviewAdminApiSlice";
import { LoadError, Pager, Person, RowsLoading, errorText } from "layouts/user/ndShared";

const PAGE_SIZE = 20;
const uname = (u) => u?.nickname || u?.name || "Ẩn danh";

export default function ReviewModerationPage() {
  const [hidden, setHiddenFilter] = useState("false");
  const [targetType, setTargetType] = useState(""); // "" | tournament | venue
  const [page, setPage] = useState(1);

  const { data, isFetching, isError, error, refetch } = useAdminListReviewsQuery({
    targetType: targetType || undefined,
    hidden,
    page,
    limit: PAGE_SIZE,
  });
  const [setHidden, { isLoading: saving }] = useAdminSetReviewHiddenMutation();

  const items = data?.items || [];
  const total = data?.total || 0;

  const toggleHidden = async (row) => {
    const hide = !row.hidden;
    if (hide) {
      const ok = await confirmDialog({
        title: "Ẩn đánh giá này?",
        text: `Người khác sẽ không thấy đánh giá của ${uname(row.reviewer)} nữa. Có thể hiện lại bất cứ lúc nào.`,
        confirm: "Ẩn đánh giá",
      });
      if (!ok) return;
    }
    try {
      await setHidden({ id: row._id, hidden: hide }).unwrap();
      toast.success(hide ? "Đã ẩn đánh giá" : "Đánh giá đã hiện lại");
    } catch (e) {
      toast.error(errorText(e, "Chưa đổi được, hãy thử lại"));
    }
  };

  let body;
  if (isError) {
    body = <LoadError what="danh sách đánh giá" error={error} onRetry={refetch} />;
  } else if (!data) {
    body = <RowsLoading />;
  } else if (!items.length) {
    body = (
      <Empty
        icon="reviews"
        title={hidden === "true" ? "Chưa ẩn đánh giá nào" : "Chưa có đánh giá nào"}
        text={
          hidden === "true"
            ? "Đánh giá bị ẩn sẽ nằm ở đây để hiện lại khi cần."
            : "Đánh giá giải và sân của người dùng sẽ hiện ở đây."
        }
      />
    );
  } else {
    body = (
      <>
        <ul className="kit-list" style={{ opacity: isFetching ? 0.6 : 1 }}>
          {items.map((r) => (
            <li className="nd-req" key={r._id}>
              <div className="nd-req-main">
                <Person
                  user={r.reviewer}
                  name={uname(r.reviewer)}
                  sub={fmtDateTime(r.createdAt)}
                />
                <div className="nd-tags">
                  <Rating
                    value={Number(r.rating) || 0}
                    readOnly
                    size="small"
                    getLabelText={(v) => `${v} sao`}
                  />
                  <span className="nd-sub">
                    {r.targetType === "tournament" ? "Giải" : "Sân"}{" "}
                    {r.targetName || `không còn tên (mã ${r.targetId})`}
                  </span>
                  {r.verified ? <Tag tone="good">Đã tham gia thật</Tag> : null}
                </div>
                {r.comment ? (
                  <p className="nd-quote">{r.comment}</p>
                ) : (
                  <span className="nd-sub">Chỉ chấm sao, không viết nhận xét</span>
                )}
              </div>
              <div className="nd-req-do">
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  disabled={saving}
                  onClick={() => toggleHidden(r)}
                >
                  {r.hidden ? "Hiện lại" : "Ẩn đánh giá"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <Pager
          page={page}
          pageSize={PAGE_SIZE}
          shown={items.length}
          total={total}
          unit="đánh giá"
          onChange={setPage}
        />
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Ẩn đánh giá vi phạm về giải và sân. Đã ẩn vẫn hiện lại được." />
      <div className="kit-stack">
        <FilterBar>
          <Segments
            label="Đang hiện hay đã ẩn"
            value={hidden}
            onChange={(v) => {
              setHiddenFilter(v);
              setPage(1);
            }}
            options={[
              { value: "false", label: "Đang hiện" },
              { value: "true", label: "Đã ẩn" },
            ]}
          />
          <Segments
            label="Đánh giá về"
            value={targetType}
            onChange={(v) => {
              setTargetType(v);
              setPage(1);
            }}
            options={[
              { value: "", label: "Giải và sân" },
              { value: "tournament", label: "Giải đấu" },
              { value: "venue", label: "Sân" },
            ]}
          />
        </FilterBar>
        <Section flush className="tl-card">
          {body}
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
