// Bảng các buổi phát thử, dùng chung cho Facebook và YouTube.
/* eslint-disable react/prop-types */
import { Button } from "dreamspos/ui";
import { Empty, Section, Tag, fmtDateTime, statusOf } from "dreamspos/kit";
import { LIVE_TEST_STATUS, LoadError, LoadingRows, OutLink } from "./liveShared";

export default function LiveTestSessions({
  title,
  desc,
  nameHead,
  nameOf,
  showOwner,
  items,
  error,
  onReload,
  onStop,
  emptyText,
  errorOf = (s) => s.error,
}) {
  let body;
  if (error && !items) {
    body = (
      <div className="kit-card-body">
        <LoadError error={error} what="danh sách buổi phát thử" onRetry={onReload} />
      </div>
    );
  } else if (!items) {
    body = <LoadingRows rows={3} />;
  } else if (!items.length) {
    body = <Empty icon="live_tv" title="Chưa phát thử lần nào" text={emptyText} />;
  } else {
    body = (
      <table className="kit-table lv-stack">
        <thead>
          <tr>
            <th>{nameHead}</th>
            {showOwner ? <th>Tài khoản</th> : null}
            <th>Trạng thái</th>
            <th>Bắt đầu</th>
            <th>Xem</th>
            <th aria-label="Thao tác" />
          </tr>
        </thead>
        <tbody>
          {items.map((s) => {
            const st = statusOf(LIVE_TEST_STATUS, s.status);
            const active = ["starting", "live"].includes(s.status);
            return (
              <tr key={s.sessionId}>
                <td style={{ minWidth: 180 }}>
                  <span className="lv-name">{nameOf(s)}</span>
                  {s.error ? <div className="lv-err">{errorOf(s)}</div> : null}
                </td>
                {showOwner ? <td>{s.ownerName || "—"}</td> : null}
                <td>
                  <Tag tone={st.tone}>{st.label}</Tag>
                </td>
                <td className="kit-num" style={{ whiteSpace: "nowrap" }}>
                  {fmtDateTime(s.startedAt)}
                </td>
                <td>{s.permalinkUrl ? <OutLink href={s.permalinkUrl}>Mở</OutLink> : "—"}</td>
                <td className="kit-end">
                  {active ? (
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      onClick={() => onStop(s.sessionId)}
                    >
                      Dừng
                    </Button>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }
  return (
    <Section
      flush
      title={title}
      desc={desc}
      actions={
        <Button size="small" variant="outlined" color="inherit" onClick={() => onReload()}>
          Tải lại
        </Button>
      }
    >
      {body}
    </Section>
  );
}
