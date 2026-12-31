import { useMemo, useState } from "react";
import Icon from "@mui/material/Icon";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Alert, Button } from "dreamspos/ui";
import { Empty, PageTop, Section, Tag, confirmDialog } from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useFbLiveTestPagesQuery,
  useFbLiveTestSessionsQuery,
  useStartFbLiveTestMutation,
  useStopFbLiveTestMutation,
  useStopAllFbLiveTestMutation,
} from "slices/adminFacebookApi";
import { LoadError, LoadingRows, errText, viFb } from "./liveShared";
import LiveTestSessions from "./LiveTestSessions";

const accountOf = (p) =>
  p.ownerName ||
  (p.account ? p.account.replace(/^acct:/, "Tài khoản chưa rõ tên, đuôi ") : "Chưa rõ tài khoản");

export default function FbLiveTestPage() {
  // Hỏi lại mỗi 4 giây để thấy trạng thái cập nhật.
  const { data, error, refetch } = useFbLiveTestSessionsQuery(undefined, { pollingInterval: 4000 });
  const {
    data: pagesData,
    error: pagesError,
    isFetching: pagesFetching,
    refetch: refetchPages,
  } = useFbLiveTestPagesQuery(undefined, { pollingInterval: 6000 });
  const [startTest, { isLoading: starting }] = useStartFbLiveTestMutation();
  const [stopOne] = useStopFbLiveTestMutation();
  const [stopAll, { isLoading: stoppingAll }] = useStopAllFbLiveTestMutation();

  const [selected, setSelected] = useState(() => new Set());

  const liveCount = data?.liveCount ?? 0;
  const pages = pagesData?.pages || [];
  const freePages = pages.filter((p) => p.testable);

  // Tài khoản có từ hai trang thì đứng thành nhóm riêng, tài khoản một trang gom chung một lưới.
  const { groups, singles } = useMemo(() => {
    const m = new Map();
    pages.forEach((p) => {
      const key = accountOf(p);
      if (!m.has(key)) m.set(key, []);
      m.get(key).push(p);
    });
    const all = [...m.entries()];
    return {
      groups: all.filter(([, list]) => list.length > 1),
      singles: all.filter(([, list]) => list.length === 1).map(([, list]) => list[0]),
    };
  }, [pages]);

  const toggle = (pageId) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(pageId)) next.delete(pageId);
      else next.add(pageId);
      return next;
    });
  const addMany = (list) =>
    setSelected((prev) => {
      const next = new Set(prev);
      list.forEach((p) => next.add(p.pageId));
      return next;
    });
  const clearSelection = () => setSelected(new Set());

  const onStart = async () => {
    const pageIds = [...selected];
    if (!pageIds.length) {
      toast.info("Chọn ít nhất một trang để phát thử.");
      return;
    }
    const ok = await confirmDialog({
      title: `Phát thử lên ${pageIds.length} trang?`,
      text: "Đây là buổi phát thật, người theo dõi trang có thể nhìn thấy. Mỗi buổi tự dừng sau 15 phút.",
      confirm: "Bắt đầu phát thử",
    });
    if (!ok) return;
    try {
      const res = await startTest({ pageIds }).unwrap();
      const okN = (res.created || []).filter((c) => c.status === "live").length;
      const errN = (res.created || []).filter((c) => c.status === "error").length;
      const say = `${okN} trang đang phát${errN ? `, ${errN} trang lỗi` : ""}${
        res.stoppedReason ? `. ${viFb(res.stoppedReason)}` : ""
      }`;
      if (okN) toast.success(say);
      else toast.error(say);
      clearSelection();
      refetch();
      refetchPages();
    } catch (err) {
      toast.error(errText(err, "Chưa bắt đầu được buổi phát thử"));
    }
  };

  const onStopOne = async (sessionId) => {
    try {
      await stopOne(sessionId).unwrap();
      toast.info("Đã dừng buổi phát thử");
      refetchPages();
    } catch (err) {
      toast.error(errText(err, "Chưa dừng được"));
    }
  };

  const onStopAll = async () => {
    const ok = await confirmDialog({
      title: "Dừng tất cả buổi phát thử?",
      text: `${liveCount} buổi đang phát sẽ kết thúc ngay. Trận đấu đang phát thật không bị ảnh hưởng.`,
      confirm: "Dừng tất cả",
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await stopAll().unwrap();
      toast.success(`Đã dừng ${res.stopped || 0} buổi phát thử`);
      refetchPages();
    } catch (err) {
      toast.error(errText(err, "Chưa dừng được"));
    }
  };

  let picker;
  if (pagesError && !pagesData) {
    picker = <LoadError error={pagesError} what="danh sách trang Facebook" onRetry={refetchPages} />;
  } else if (!pagesData) {
    picker = <LoadingRows rows={3} />;
  } else if (!pages.length) {
    picker = (
      <Empty
        icon="link_off"
        title="Chưa có trang Facebook nào"
        text="Thêm tài khoản Facebook quản lý trang, hệ thống sẽ tự lấy danh sách trang."
        action={
          <Button component={Link} to="/admin/fb-boot-tokens" variant="outlined">
            Thêm tài khoản Facebook
          </Button>
        }
      />
    );
  } else {
    const pageOption = (p, account) => (
      <label className="lv-check" key={p.pageId} data-off={!p.testable || undefined}>
        <input
          type="checkbox"
          checked={selected.has(p.pageId)}
          disabled={!p.testable}
          onChange={() => toggle(p.pageId)}
        />
        <span>
          {p.pageName}{" "}
          {p.testable ? null : (
            <Tag tone={p.needsReauth ? "bad" : "default"}>
              {p.needsReauth ? "Cần đăng nhập lại" : viFb(p.reason)}
            </Tag>
          )}
          {account ? <small>{account}</small> : null}
        </span>
      </label>
    );
    picker = (
      <div className="kit-stack">
        {groups.map(([account, list]) => {
          const free = list.filter((p) => p.testable);
          return (
            <div key={account}>
              <div className="kit-row">
                <span className="lv-name">{account}</span>
                <span className="kit-sub">
                  {free.length}/{list.length} trang rảnh
                </span>
                {free.length ? (
                  <button type="button" className="kit-link" onClick={() => addMany(free)}>
                    Chọn cả nhóm
                  </button>
                ) : null}
              </div>
              <div className="lv-checks">{list.map((p) => pageOption(p))}</div>
            </div>
          );
        })}
        {singles.length ? (
          <div className="lv-checks">{singles.map((p) => pageOption(p, accountOf(p)))}</div>
        ) : null}
      </div>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Phát một hình mẫu lên nhiều trang Facebook cùng lúc để biết hệ thống chịu được bao nhiêu trận. Không cần camera."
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
          Đây là buổi phát thật, hiện công khai trên trang với tiêu đề có chữ TEST LIVE. Mỗi buổi tự dừng
          sau 15 phút, nhưng nên bấm Dừng tất cả ngay khi thử xong.
        </Alert>
        <Section
          title="Chọn trang để phát thử"
          desc={`Đã chọn ${selected.size}, còn ${freePages.length} trang rảnh. Trang không chọn được có ghi lý do.`}
          actions={
            <>
              <button
                type="button"
                className="kit-link"
                onClick={() => setSelected(new Set(freePages.map((p) => p.pageId)))}
                disabled={!freePages.length}
              >
                Chọn mọi trang rảnh
              </button>
              {selected.size ? (
                <button type="button" className="kit-link" onClick={clearSelection}>
                  Bỏ chọn
                </button>
              ) : null}
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                onClick={() => refetchPages()}
                disabled={pagesFetching}
              >
                Tải lại
              </Button>
            </>
          }
        >
          {picker}
          <div className="kit-row" style={{ marginTop: 16 }}>
            <Button
              variant="contained"
              startIcon={<Icon>play_circle</Icon>}
              onClick={onStart}
              disabled={starting || selected.size === 0}
            >
              {starting ? "Đang bắt đầu…" : `Phát thử lên ${selected.size} trang`}
            </Button>
          </div>
        </Section>

        <LiveTestSessions
          title="Các buổi phát thử gần đây"
          desc="Chờ 5 đến 10 giây sau khi bắt đầu rồi bấm Mở để xem có lên hình không."
          nameHead="Trang"
          nameOf={(s) => s.pageName || s.pageId}
          showOwner
          items={data?.items}
          error={error}
          onReload={refetch}
          onStop={onStopOne}
          emptyText="Chọn trang ở trên rồi bấm Phát thử."
          errorOf={(s) => viFb(s.error)}
        />

        <Section title="Trang không lên hình?">
          <ul className="lv-notes">
            <li>
              Kiểm tra kết nối của trang ở{" "}
              <Link className="lv-link" to="/admin/fb-tokens">
                Kết nối trang Facebook
              </Link>
              .
            </li>
            <li>Dừng bớt buổi phát thử: phát nhiều luồng cùng lúc có thể làm máy chủ quá tải.</li>
          </ul>
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
