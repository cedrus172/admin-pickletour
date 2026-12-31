/* eslint-disable react/prop-types */
// layouts/FanpageReviewPage.jsx — Duyệt Fanpage (yêu cầu tạo trang của CLB / BTC / sân / thương hiệu)
import { useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import { Avatar, Button } from "dreamspos/ui";
import {
  Empty,
  Facts,
  FilterBar,
  PageTop,
  Section,
  Segments,
  StatusTag,
  SwitchRow,
  Tag,
  confirmDialog,
  fmtDateTime,
  fmtNumber,
  promptDialog,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useAdminListFanpagesQuery,
  useAdminReviewFanpageMutation,
} from "slices/fanpageAdminApiSlice";
import { LoadError, LoadRows, errorText } from "./noidung/parts";

const PAGE_STATUS = {
  pending: { label: "Chờ duyệt", tone: "warn" },
  approved: { label: "Đã duyệt", tone: "good" },
  rejected: { label: "Từ chối", tone: "bad" },
  suspended: { label: "Tạm khoá", tone: "default" },
};
const KIND_LABEL = {
  club: "Câu lạc bộ",
  organizer: "Ban tổ chức",
  venue: "Sân",
  brand: "Thương hiệu",
  community: "Cộng đồng",
  official: "Chính thức",
};
const EMPTY_TITLE = {
  pending: "Không còn Fanpage nào chờ duyệt",
  approved: "Chưa có Fanpage nào được duyệt",
  rejected: "Chưa từ chối Fanpage nào",
  suspended: "Không có Fanpage nào đang bị khoá",
};
const userName = (u) => u?.nickname || u?.name || "Không rõ";

function FanpageCard({ p, onAction, busy }) {
  return (
    <Section className="fp-card" flush>
      {p.cover ? (
        <a
          className="fp-cover"
          href={p.cover}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Mở ảnh bìa của ${p.name}`}
          style={{ backgroundImage: `url("${p.cover}")` }}
        />
      ) : null}
      <div className="fp-body">
        <div className="fp-head">
          <Avatar src={p.avatar || undefined} alt="" sx={{ width: 56, height: 56 }}>
            {(p.name || "?").slice(0, 1)}
          </Avatar>
          <div>
            <h5>{p.name}</h5>
            <div className="ct-tags">
              <StatusTag map={PAGE_STATUS} value={p.status} />
              <Tag>{KIND_LABEL[p.kind] || p.kind}</Tag>
              {p.verified ? <Tag tone="info">Dấu tích xanh</Tag> : null}
              <span className="kit-sub">@{p.slug}</span>
            </div>
          </div>
          <div className="ct-do">
            {p.status === "approved" && !p.isOfficial ? (
              <Button
                variant="outlined"
                color="inherit"
                disabled={busy}
                onClick={() => onAction(p, "suspend")}
              >
                Tạm khoá
              </Button>
            ) : null}
            {p.status === "pending" ? (
              <Button
                variant="outlined"
                color="error"
                disabled={busy}
                onClick={() => onAction(p, "reject")}
              >
                Từ chối
              </Button>
            ) : null}
            {p.status !== "approved" ? (
              <Button
                variant="outlined"
                color="success"
                startIcon={<Icon>check</Icon>}
                disabled={busy}
                onClick={() => onAction(p, "approve")}
              >
                {p.status === "suspended" ? "Mở lại" : "Duyệt"}
              </Button>
            ) : null}
          </div>
        </div>
        <p className="ct-text">
          {p.description || <span className="kit-sub">Chưa có mô tả</span>}
        </p>
        {p.reviewNote ? (
          <p className="ct-text fd-quote">
            <strong>Lý do đã gửi chủ trang:</strong> {p.reviewNote}
          </p>
        ) : null}
        <Facts
          rows={[
            ["Người tạo", userName(p.createdBy)],
            p.phone && ["Số điện thoại", p.phone],
            p.province && ["Tỉnh, thành", p.province],
            p.website && [
              "Trang web",
              <a
                key="w"
                className="ct-link"
                href={p.website}
                target="_blank"
                rel="noopener noreferrer"
              >
                {p.website}
              </a>,
            ],
            [
              "Hoạt động",
              `${fmtNumber(p.followerCount)} người theo dõi, ${fmtNumber(p.postCount)} bài`,
            ],
            ["Gửi yêu cầu", fmtDateTime(p.createdAt)],
            p.reviewedAt && ["Xử lý lần cuối", fmtDateTime(p.reviewedAt)],
            p.verifyDocs?.length > 0 && [
              "Giấy tờ xác minh",
              <span key="d" className="kit-row">
                {p.verifyDocs.map((u, i) => (
                  <a key={u} className="ct-link" href={u} target="_blank" rel="noopener noreferrer">
                    Mở tệp {i + 1}
                  </a>
                ))}
              </span>,
            ],
          ]}
        />
        <SwitchRow
          label="Dấu tích xanh"
          hint={
            p.isOfficial
              ? "Trang chính thức luôn có dấu tích xanh"
              : "Cho người dùng biết trang đã được xác minh"
          }
          checked={p.verified}
          disabled={busy || p.isOfficial}
          onChange={() => onAction(p, "verify")}
        />
      </div>
    </Section>
  );
}

export default function FanpageReviewPage() {
  const [status, setStatus] = useState("pending");
  const { data, isFetching, error, refetch } = useAdminListFanpagesQuery({ status });
  const [review, { isLoading: busy }] = useAdminReviewFanpageMutation();
  const items = data?.items || [];
  const counts = data?.counts || {};

  const run = async (body, okMsg) => {
    try {
      await review(body).unwrap();
      toast.success(okMsg);
    } catch (e) {
      toast.error(errorText(e, "Chưa lưu được. Thử lại sau ít phút."));
    }
  };

  const onAction = async (p, action) => {
    if (action === "approve") {
      const ok = await confirmDialog({
        title: p.status === "suspended" ? "Mở lại Fanpage này?" : "Duyệt Fanpage này?",
        text: `"${p.name}" sẽ hiện công khai, được đăng bài và story.`,
        confirm: p.status === "suspended" ? "Mở lại" : "Duyệt",
      });
      if (ok) await run({ id: p._id, status: "approved" }, `Đã duyệt Fanpage ${p.name}`);
      return;
    }
    if (action === "verify") {
      await run(
        { id: p._id, verified: !p.verified },
        p.verified ? "Đã bỏ dấu tích xanh" : "Đã gắn dấu tích xanh"
      );
      return;
    }
    const suspend = action === "suspend";
    const note = await promptDialog({
      title: suspend ? `Tạm khoá ${p.name}?` : `Từ chối ${p.name}?`,
      text: suspend
        ? "Trang ngừng hiện và không đăng bài được cho tới khi bạn mở lại."
        : "Chủ trang sẽ nhận lý do để sửa rồi gửi lại.",
      label: "Lý do gửi cho chủ trang",
      placeholder: "Ví dụ: Ảnh đại diện chưa rõ, vui lòng bổ sung giấy tờ xác minh câu lạc bộ",
      multiline: true,
      required: true,
      confirm: suspend ? "Tạm khoá" : "Từ chối",
      danger: true,
    });
    if (note === null) return;
    await run(
      { id: p._id, status: suspend ? "suspended" : "rejected", note: note.trim() },
      suspend ? `Đã tạm khoá ${p.name}` : `Đã từ chối ${p.name}`
    );
  };

  let body;
  if (error && !data) {
    body = (
      <Section flush className="ct-flat">
        <LoadError what="danh sách Fanpage" error={error} onRetry={refetch} />
      </Section>
    );
  } else if (!data) {
    body = (
      <Section flush className="ct-flat">
        <LoadRows rows={3} height={120} />
      </Section>
    );
  } else if (!items.length && !isFetching) {
    body = (
      <Section flush className="ct-flat">
        <Empty icon="verified" title={EMPTY_TITLE[status]} />
      </Section>
    );
  } else {
    body = (
      <div className="kit-stack" aria-busy={isFetching} style={{ opacity: isFetching ? 0.6 : 1 }}>
        {items.map((p) => (
          <FanpageCard key={p._id} p={p} onAction={onAction} busy={busy} />
        ))}
      </div>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Câu lạc bộ, ban tổ chức, sân và thương hiệu gửi yêu cầu từ app. Trang chỉ hiện và đăng bài được sau khi duyệt."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            onClick={refetch}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar>
          <Segments
            label="Lọc theo trạng thái"
            value={status}
            onChange={setStatus}
            options={Object.entries(PAGE_STATUS).map(([value, s]) => ({
              value,
              label: s.label,
              count: counts[value] || 0,
            }))}
          />
        </FilterBar>
        {body}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
