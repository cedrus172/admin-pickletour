// Cắt video YouTube dài thành video riêng từng trận rồi đưa lên Google Drive.
// useClipSplit giữ trạng thái ở trang để tiến độ vẫn được theo dõi khi đóng hộp thoại.
/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
} from "dreamspos/ui";
import { Fold, StatusTag } from "dreamspos/kit";
import {
  useLazyClipSplitPlanQuery,
  useLazyClipSplitStatusQuery,
  useStartClipSplitMutation,
} from "slices/clipSplitApiSlice";
import { Note } from "./fields";
import { errorText } from "./util";

export function useClipSplit(tournamentId, say) {
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState(null);
  const [job, setJob] = useState(null);
  const [fetchPlan, { isFetching: planning }] = useLazyClipSplitPlanQuery();
  const [fetchStatus] = useLazyClipSplitStatusQuery();
  const [start, { isLoading: starting }] = useStartClipSplitMutation();

  useEffect(() => {
    if (job?.state !== "running") return undefined;
    const timer = setInterval(async () => {
      try {
        const res = await fetchStatus({ tournamentId }).unwrap();
        setJob(res?.job || null);
      } catch {
        // mất kết nối một nhịp: lần hỏi sau thử lại
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [job, tournamentId, fetchStatus]);

  const run = async (matchIds = null) => {
    try {
      const res = await start({ tournamentId, matchIds }).unwrap();
      setJob(res?.job || null);
      say(
        res?.ok ? "success" : "info",
        res?.message || (res?.ok ? "Đã bắt đầu cắt video" : "Không có trận nào để cắt")
      );
    } catch (e) {
      say("error", errorText(e, "Chưa bắt đầu cắt được"));
    }
  };

  return {
    open,
    plan,
    job,
    planning,
    starting,
    close: () => setOpen(false),
    run,
    openAll: async () => {
      setOpen(true);
      setPlan(null);
      try {
        setPlan(await fetchPlan({ tournamentId }).unwrap());
      } catch (e) {
        say("error", errorText(e, "Chưa tải được danh sách trận để cắt"));
      }
      try {
        const res = await fetchStatus({ tournamentId }).unwrap();
        setJob(res?.job || null);
      } catch {
        // chưa có lần cắt nào hoặc máy chủ không trả lời: hộp thoại vẫn dùng được
      }
    },
    cutOne: async (matchId) => {
      setOpen(true);
      setPlan(null);
      await run([matchId]);
    },
  };
}

export function ClipDialog({ clip }) {
  const { open, plan, job, planning, starting, close, run } = clip;
  const done = Number(job?.done || 0);
  const failed = Number(job?.failed || 0);
  const total = Number(job?.total || 0);
  const running = job?.state === "running";
  return (
    <Dialog open={open} onClose={close} maxWidth="sm" fullWidth>
      <DialogTitle>Cắt video theo từng trận</DialogTitle>
      <DialogContent>
        <div className="gd-form">
          <p className="gd-text">
            Hệ thống tải video YouTube dài một lần, cắt theo mốc bắt đầu của mỗi trận, đưa lên Google
            Drive ở chế độ công khai rồi gắn đường dẫn riêng cho từng trận. Video phải thuộc kênh của
            PickleTour.
          </p>
          {planning ? (
            <div className="kit-row" role="status">
              <CircularProgress size={18} />
              Đang tìm các trận có video…
            </div>
          ) : plan ? (
            <Note tone={plan.total ? "info" : "warning"}>
              {plan.total
                ? `Sẽ cắt ${plan.total} trận từ ${plan.groups?.length || 0} video.`
                : "Không có trận nào gắn video YouTube dài để cắt."}
            </Note>
          ) : null}
          {job ? (
            <div className="gd-form">
              <div className="kit-row">
                <StatusTag value={job.state} />
                <span className="kit-num">
                  {`${done}/${total} trận xong${failed ? `, ${failed} trận lỗi` : ""}`}
                </span>
              </div>
              {total ? (
                <LinearProgress
                  variant="determinate"
                  value={Math.min(100, Math.round(((done + failed) / total) * 100))}
                />
              ) : null}
              {job.error ? <Note tone="error">{job.error}</Note> : null}
              {Array.isArray(job.logs) && job.logs.length ? (
                <Fold title="Nhật ký chạy">
                  <pre className="gd-log">{job.logs.slice(-40).join("\n")}</pre>
                </Fold>
              ) : null}
            </div>
          ) : null}
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={close}>
          Đóng
        </Button>
        <Button
          variant="contained"
          disabled={starting || running || Boolean(plan && !plan.total)}
          onClick={() => run()}
        >
          {running ? "Đang cắt…" : "Cắt cả giải"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
