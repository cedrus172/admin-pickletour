// src/layouts/match/AdminMatchLogsPanel.jsx
// Diễn biến trận: từng lần bấm của trọng tài, mới nhất ở trên.
import { useState } from "react";
import PropTypes from "prop-types";
import { toast } from "react-toastify";
import { Button, Pagination, Skeleton } from "dreamspos/ui";
import { Empty, Fold, Segments, StatusTag, fmtDate, fmtRelative } from "dreamspos/kit";
import { LOG_TYPE, logText } from "./matchText";

const PAGE = 50;
const clock = (v) =>
  new Date(v).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export default function AdminMatchLogsPanel({ logs, names }) {
  const [order, setOrder] = useState("desc");
  const [page, setPage] = useState(1);

  if (!logs) {
    return (
      <div className="md-note" aria-busy="true">
        <Skeleton height={36} />
        <Skeleton height={36} />
      </div>
    );
  }
  if (!logs.length) {
    return (
      <Empty
        icon="history"
        title="Chưa có diễn biến nào"
        text="Khi trọng tài chấm trận, từng lần ghi điểm, hoàn tác và đổi giao sẽ hiện ở đây."
      />
    );
  }

  const time = (r) => new Date(r.at || 0).getTime() || 0;
  const rows = logs
    .map((r, i) => ({ ...r, no: r.idx ?? i }))
    .sort((a, b) => (time(a) - time(b) || a.no - b.no) * (order === "desc" ? -1 : 1));
  const pages = Math.ceil(rows.length / PAGE);
  const at = Math.min(page, pages);
  const raw = JSON.stringify(logs, null, 2);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(raw);
      toast.success("Đã chép dữ liệu gốc");
    } catch {
      toast.error("Trình duyệt không cho chép. Bôi đen rồi chép tay.");
    }
  };

  return (
    <>
      <div className="md-bar">
        <span className="kit-sub">{rows.length} lần bấm</span>
        <Segments
          label="Thứ tự"
          value={order}
          onChange={(v) => {
            setOrder(v);
            setPage(1);
          }}
          options={[
            { value: "desc", label: "Mới trước" },
            { value: "asc", label: "Cũ trước" },
          ]}
        />
      </div>
      <table className="kit-table md-log">
        <thead>
          <tr>
            <th>Lúc</th>
            <th>Việc</th>
            <th>Chi tiết</th>
            <th>Người bấm</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice((at - 1) * PAGE, at * PAGE).map((r) => (
            <tr key={r._id || `${r.at}-${r.no}`}>
              <td className="kit-num">
                {r.at ? (
                  <>
                    {clock(r.at)}
                    <div className="kit-sub">
                      {fmtDate(r.at)}, {fmtRelative(r.at)}
                    </div>
                  </>
                ) : (
                  "—"
                )}
              </td>
              <td>
                <StatusTag map={LOG_TYPE} value={r.type} />
              </td>
              <td className="md-wide">{logText(r, names) || "—"}</td>
              <td>
                {r.by?.nickname || r.by?.name || "—"}
                {r.by?.nickname && r.by?.name && r.by.name !== r.by.nickname ? (
                  <div className="kit-sub">{r.by.name}</div>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {pages > 1 ? (
        <div className="kit-pager">
          <span>
            Trang {at} trong {pages}
          </span>
          <Pagination count={pages} page={at} onChange={(_, v) => setPage(v)} size="small" />
        </div>
      ) : null}
      <div style={{ padding: "0 20px 12px" }}>
        <Fold title="Dữ liệu gốc">
          <div className="kit-stack">
            <div>
              <Button size="small" variant="outlined" color="inherit" onClick={copy}>
                Chép dữ liệu gốc
              </Button>
            </div>
            <pre className="md-raw">{raw}</pre>
          </div>
        </Fold>
      </div>
    </>
  );
}

const side = PropTypes.shape({ text: PropTypes.string, known: PropTypes.bool });
AdminMatchLogsPanel.propTypes = {
  logs: PropTypes.arrayOf(
    PropTypes.shape({
      _id: PropTypes.string,
      idx: PropTypes.number,
      type: PropTypes.string,
      at: PropTypes.string,
      by: PropTypes.shape({ name: PropTypes.string, nickname: PropTypes.string }),
      // eslint-disable-next-line react/forbid-prop-types
      payload: PropTypes.any,
    })
  ),
  names: PropTypes.shape({ A: side, B: side }).isRequired,
};
AdminMatchLogsPanel.defaultProps = { logs: undefined };
