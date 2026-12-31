import { useState } from "react";
import Icon from "@mui/material/Icon";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Alert, Button, TextField } from "dreamspos/ui";
import { Fold, PageTop, Section, confirmDialog } from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useYtLiveTestSessionsQuery,
  useStartYtLiveTestMutation,
  useStopYtLiveTestMutation,
  useStopAllYtLiveTestMutation,
} from "slices/youtubeAdminApiSlice";
import { errText } from "./liveShared";
import LiveTestSessions from "./LiveTestSessions";

export default function YtLiveTestPage() {
  const { data, error, refetch } = useYtLiveTestSessionsQuery(undefined, { pollingInterval: 4000 });
  const [startTest, { isLoading: starting }] = useStartYtLiveTestMutation();
  const [stopOne] = useStopYtLiveTestMutation();
  const [stopAll, { isLoading: stoppingAll }] = useStopAllYtLiveTestMutation();
  const [count, setCount] = useState(2);

  const liveCount = data?.liveCount ?? 0;
  const want = Number(count) || 1;

  const onStart = async () => {
    const ok = await confirmDialog({
      title: `Phát thử ${want} luồng lên YouTube?`,
      text: "Đây là buổi phát thật trên kênh đã kết nối. Mỗi luồng tự dừng sau 15 phút.",
      confirm: "Bắt đầu phát thử",
    });
    if (!ok) return;
    try {
      const res = await startTest({ count: want }).unwrap();
      const okN = (res.created || []).filter((c) => c.status === "live").length;
      const errN = (res.created || []).filter((c) => c.status === "error").length;
      const firstErr = (res.created || []).find((c) => c.status === "error")?.error;
      const say = `${okN} luồng đang phát${errN ? `, ${errN} luồng lỗi` : ""}`;
      if (okN) toast.success(say);
      else toast.error(say);
      if (errN && firstErr) toast.warning(firstErr);
      refetch();
    } catch (err) {
      toast.error(errText(err, "Chưa bắt đầu được buổi phát thử"));
    }
  };

  const onStopOne = async (sessionId) => {
    try {
      await stopOne(sessionId).unwrap();
      toast.info("Đã dừng luồng phát thử");
    } catch (err) {
      toast.error(errText(err, "Chưa dừng được"));
    }
  };

  const onStopAll = async () => {
    const ok = await confirmDialog({
      title: "Dừng tất cả luồng phát thử?",
      text: `${liveCount} luồng đang phát sẽ kết thúc ngay. Trận đấu đang phát thật không bị ảnh hưởng.`,
      confirm: "Dừng tất cả",
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await stopAll().unwrap();
      toast.success(`Đã dừng ${res.stopped || 0} luồng`);
    } catch (err) {
      toast.error(errText(err, "Chưa dừng được"));
    }
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Phát một hình mẫu lên kênh YouTube bằng nhiều luồng cùng lúc để biết kênh và máy chủ chịu được bao nhiêu trận."
        actions={
          <Button
            variant="outlined"
            color="error"
            startIcon={<Icon>stop_circle</Icon>}
            onClick={onStopAll}
            disabled={stoppingAll || liveCount === 0}
          >
            Dừng tất cả{liveCount ? ` (${liveCount})` : ""}
          </Button>
        }
      />
      <div className="kit-stack">
        <Alert severity="warning">
          Đây là buổi phát thật trên kênh YouTube, mặc định chỉ ai có đường dẫn mới xem được. Mỗi luồng tự
          dừng sau 15 phút, nhưng nên bấm Dừng tất cả ngay khi thử xong.
        </Alert>
        <Section title="Bắt đầu phát thử">
          <div style={{ maxWidth: 260 }}>
            <TextField
              type="number"
              fullWidth
              label="Số luồng phát cùng lúc"
              value={count}
              onChange={(e) => setCount(e.target.value)}
              inputProps={{ min: 1, max: 6 }}
              helperText="Từ 1 đến 6 luồng."
            />
          </div>
          <div className="kit-row" style={{ marginTop: 16 }}>
            <Button
              variant="contained"
              startIcon={<Icon>play_circle</Icon>}
              onClick={onStart}
              disabled={starting}
            >
              {starting ? "Đang bắt đầu…" : `Phát thử ${want} luồng`}
            </Button>
          </div>
        </Section>

        <LiveTestSessions
          title="Các luồng phát thử gần đây"
          desc="YouTube lên hình chậm hơn Facebook, chờ 10 đến 20 giây rồi bấm Mở để xem."
          nameHead="Buổi phát"
          nameOf={(s) => s.title || s.broadcastId}
          items={data?.items}
          error={error}
          onReload={refetch}
          onStop={onStopOne}
          emptyText="Nhập số luồng ở trên rồi bấm Phát thử."
        />

        <Section title="Phát thử bị lỗi?">
          <ul className="lv-notes">
            <li>
              Kiểm tra kênh đã kết nối chưa ở{" "}
              <Link className="lv-link" to="/admin/youtube-live">
                trang kết nối YouTube
              </Link>
              .
            </li>
            <li>Kênh phải được YouTube cho phép phát trực tiếp.</li>
            <li>YouTube giới hạn số buổi phát cùng lúc trên một kênh, vượt quá sẽ báo lỗi. Thử ít luồng hơn.</li>
          </ul>
          <Fold>
            Chế độ xem của buổi phát lấy từ cấu hình <span className="lv-mono">YT_BROADCAST_PRIVACY</span>,
            mặc định là <span className="lv-mono">unlisted</span>.
          </Fold>
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
