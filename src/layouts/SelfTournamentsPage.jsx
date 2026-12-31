/* eslint-disable react/prop-types */
// layouts/SelfTournamentsPage.jsx — Giải tự tạo: duyệt lên tab Giải đấu, bật tính điểm trình, chỉnh số lượt AI
import { useState } from "react";
import {
  Avatar,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "dreamspos/ui";
import { toast } from "react-toastify";

import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import { useActSelfTournamentMutation, useGetSelfTournamentsQuery } from "slices/selfTournamentAdminApiSlice";

const WEB = "https://pickletour.vn";
const STEP = {
  draft: ["Đang nháp", "default"],
  created: ["Đang nhận đăng ký", "info"],
  drawing: ["Đang bốc thăm", "warning"],
  published: ["Đã công bố bảng", "success"],
};
const PUBLIC = {
  none: ["Chỉ người có link", "default"],
  pending: ["Xin đăng công khai", "warning"],
  approved: ["Đang công khai", "success"],
  rejected: ["Chưa duyệt", "error"],
};
const day = (s) => (s ? s.split("-").reverse().join("/") : "chưa có ngày");
const money = (n) => (n ? `${Number(n).toLocaleString("vi-VN")}đ` : "Miễn phí");
const errMsg = (e) => e?.data?.message || e?.error || "Có lỗi xảy ra";

function Item({ x, busy, onAct, onAsk }) {
  const [step, stepColor] = STEP[x.status] || STEP.draft;
  const [pub, pubColor] = PUBLIC[x.publicStatus] || PUBLIC.none;
  const t = x.tournament;
  return (
    <Card sx={{ p: 2 }}>
      <Stack direction="row" spacing={2} alignItems="flex-start">
        <Avatar variant="rounded" src={t?.image || undefined} alt={x.name} sx={{ width: 84, height: 84 }}>
          {(x.name || "?").slice(0, 1)}
        </Avatar>
        <Box flex={1} minWidth={0}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography variant="h6" fontWeight={800} sx={{ mr: 0.5 }}>
              {x.name || "Giải chưa đặt tên"}
            </Typography>
            <Chip size="small" color={pubColor} label={pub} />
            <Chip size="small" color={stepColor} variant="outlined" label={step} />
          </Stack>
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {[x.event, `${x.startTime || ""} ${day(x.date)}`.trim(), x.location].filter(Boolean).join(" · ")}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t ? `${t.registered}/${x.pairs} đăng ký` : `Dự kiến ${x.pairs || "?"} đăng ký`} · Lệ phí {money(x.fee)} · AI đã dùng {x.aiUsed}/{x.aiLimit} lượt
          </Typography>
          {x.description ? (
            <Typography variant="body2" sx={{ mt: 1, whiteSpace: "pre-wrap" }}>
              {x.description}
            </Typography>
          ) : null}
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
            <Avatar src={x.user?.avatar || undefined} sx={{ width: 26, height: 26 }}>
              {(x.user?.nickname || x.user?.name || "?").slice(0, 1)}
            </Avatar>
            <Typography variant="body2">
              <b>{x.user?.nickname || x.user?.name || "Tài khoản đã xoá"}</b>
              {x.user?.name && x.user?.nickname ? ` (${x.user.name})` : ""}
              {x.user?.phone ? ` · ${x.user.phone}` : ""}
            </Typography>
            <Chip size="small" color={x.user?.verified ? "success" : "error"} label={x.user?.verified ? "Đã KYC" : "Chưa KYC"} />
          </Stack>
          {x.publicNote ? (
            <Typography variant="body2" color="error" sx={{ mt: 1 }}>
              Lý do đã gửi: {x.publicNote}
            </Typography>
          ) : null}
        </Box>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ mt: 2 }} alignItems="center" flexWrap="wrap" useFlexGap>
        {t && x.publicStatus !== "approved" ? (
          <Button size="small" variant="contained" color="success" disabled={busy} onClick={() => onAct(x, { action: "approve" }, "Đã đăng công khai")}>
            Duyệt công khai
          </Button>
        ) : null}
        {x.publicStatus === "pending" ? (
          <Button size="small" variant="outlined" color="error" disabled={busy} onClick={() => onAsk(x, "reject")}>
            Từ chối
          </Button>
        ) : null}
        {x.publicStatus === "approved" ? (
          <Button size="small" variant="outlined" color="warning" disabled={busy} onClick={() => onAsk(x, "hide")}>
            Gỡ khỏi danh sách
          </Button>
        ) : null}
        {t ? (
          <Button size="small" component="a" href={`${WEB}/tournament/${t._id}`} target="_blank" rel="noopener noreferrer">
            Mở trang giải
          </Button>
        ) : null}
        <Button size="small" disabled={busy} onClick={() => onAsk(x, "aiLimit")}>
          Đổi số lượt AI
        </Button>
        <Box sx={{ flex: 1 }} />
        {t ? (
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <Switch
              checked={t.rated}
              disabled={busy}
              onChange={() => (t.rated ? onAct(x, { action: "unrate" }, "Đã tắt tính điểm trình") : onAsk(x, "rate"))}
              inputProps={{ "aria-label": `Tính điểm trình cho ${x.name}` }}
            />
            <Typography variant="body2">Tính điểm trình</Typography>
          </Stack>
        ) : null}
      </Stack>
    </Card>
  );
}

const ASK = {
  reject: { title: "Từ chối đăng công khai", ok: "Từ chối", color: "error", done: "Đã từ chối" },
  hide: { title: "Gỡ khỏi danh sách giải", ok: "Gỡ", color: "warning", done: "Đã gỡ khỏi danh sách" },
  rate: { title: "Bật tính điểm trình", ok: "Bật", color: "primary", done: "Đã bật tính điểm trình" },
  aiLimit: { title: "Số lượt AI của giải", ok: "Lưu", color: "primary", done: "Đã đổi số lượt AI" },
};

export default function SelfTournamentsPage() {
  const [tab, setTab] = useState("pending");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const { data, isFetching, error, refetch } = useGetSelfTournamentsQuery({ tab, q }, { refetchOnMountOrArgChange: true });
  const [act, { isLoading: busy }] = useActSelfTournamentMutation();
  const [ask, setAsk] = useState(null); // { x, kind }
  const [val, setVal] = useState("");
  const items = data?.items || [];
  const m = ask ? ASK[ask.kind] : null;

  const onAct = async (x, body, ok) => {
    try {
      await act({ id: x._id, ...body }).unwrap();
      toast.success(`${ok}: ${x.name}`);
      return true;
    } catch (e) {
      toast.error(errMsg(e));
      return false;
    }
  };
  const onAsk = (x, kind) => {
    setVal(kind === "aiLimit" ? String(x.aiLimit) : "");
    setAsk({ x, kind });
  };
  const confirm = async () => {
    const { x, kind } = ask;
    const text = val.trim();
    if ((kind === "reject" || kind === "hide") && !text) return toast.error("Nhập lý do để chủ giải biết cần sửa gì");
    if (kind === "aiLimit" && !(Number(text) >= 1 && Number(text) <= 500)) return toast.error("Số lượt từ 1 đến 500");
    const body = kind === "aiLimit" ? { action: kind, aiLimit: Number(text) } : { action: kind, note: text };
    if (await onAct(x, body, m.done)) setAsk(null);
    return null;
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <Box sx={{ p: 3 }}>
        <Stack direction="row" alignItems="center" sx={{ mb: 2 }} spacing={2}>
          <Typography variant="h4" fontWeight={700}>
            Giải tự tạo
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Button size="small" onClick={() => refetch()}>
            Làm mới
          </Button>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Giải do chủ giải tự tạo trên app với AI. Có link là dùng được ngay; chỉ hiện ở tab Giải đấu sau khi được duyệt ở đây. Mặc định không tính điểm trình.
        </Typography>
        <Stack
          component="form"
          direction="row"
          spacing={1}
          sx={{ mb: 1 }}
          onSubmit={(e) => {
            e.preventDefault();
            setQ(typed.trim());
          }}
        >
          <TextField size="small" label="Tìm theo tên giải" value={typed} onChange={(e) => setTyped(e.target.value)} sx={{ minWidth: 260 }} />
          <Button type="submit" size="small" variant="outlined">
            Tìm
          </Button>
        </Stack>
        <Tabs value={tab} onChange={(e, v) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: "divider" }}>
          <Tab value="pending" label={`Chờ duyệt (${data?.pending || 0})`} />
          <Tab value="all" label="Tất cả" />
        </Tabs>
        {isFetching && !data ? <CircularProgress /> : null}
        {error ? <Typography color="error">{errMsg(error)}</Typography> : null}
        {!isFetching && !error && !items.length ? (
          <Typography color="text.secondary">{q ? "Không tìm thấy giải nào." : tab === "pending" ? "Không có giải nào đang chờ duyệt." : "Chưa có ai tự tạo giải."}</Typography>
        ) : null}
        <Stack spacing={2}>
          {items.map((x) => (
            <Item key={x._id} x={x} busy={busy} onAct={onAct} onAsk={onAsk} />
          ))}
        </Stack>
      </Box>

      <Dialog open={Boolean(ask)} onClose={() => setAsk(null)} fullWidth maxWidth="sm">
        <DialogTitle>
          {m?.title}: {ask?.x?.name}
        </DialogTitle>
        <DialogContent>
          {ask?.kind === "rate" ? (
            <Typography variant="body2">
              Kết quả các trận kết thúc từ lúc này sẽ cộng, trừ điểm trình của VĐV. Trận đã xong trước đó không được tính lại. Chỉ bật cho ban tổ chức bạn tin tưởng.
            </Typography>
          ) : (
            <TextField
              autoFocus
              fullWidth
              multiline={ask?.kind !== "aiLimit"}
              minRows={ask?.kind !== "aiLimit" ? 3 : undefined}
              type={ask?.kind === "aiLimit" ? "number" : "text"}
              label={ask?.kind === "aiLimit" ? `Tổng số lượt (đã dùng ${ask?.x?.aiUsed})` : "Lý do (gửi cho chủ giải)"}
              value={val}
              onChange={(e) => setVal(e.target.value)}
              placeholder={ask?.kind === "aiLimit" ? "" : "Ví dụ: Tên giải chưa rõ, vui lòng ghi thêm tên CLB tổ chức…"}
              sx={{ mt: 1 }}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAsk(null)}>Huỷ</Button>
          <Button variant="contained" color={m?.color} disabled={busy} onClick={confirm}>
            {m?.ok}
          </Button>
        </DialogActions>
      </Dialog>
    </DashboardLayout>
  );
}
