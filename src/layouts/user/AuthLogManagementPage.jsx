// Nhật ký đăng nhập, đăng ký: ai, vào từ đâu, được hay không, lúc nào.
/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from "dreamspos/ui";
import {
  Empty,
  Facts,
  FilterBar,
  Fold,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Segments,
  Tag,
  fmtDateTime,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetAuthLogDetailQuery, useGetAuthLogsQuery } from "slices/adminApiSlice";
import {
  CHANNEL_LABEL,
  LoadError,
  Pager,
  Person,
  RowsLoading,
  deviceOf,
  errorText,
} from "./ndShared";

const PAGE_SIZE = 30;
const ACTION_LABEL = { login: "Đăng nhập", register: "Đăng ký" };

const userLabel = (log) => {
  const u = log?.user;
  return (
    u?.nickname || u?.name || u?.phone || u?.email || log?.loginKey || "Không rõ tài khoản"
  );
};
const contactOf = (log) => log?.email || log?.phone || log?.loginKey || "";

function DetailDialog({ id, onClose }) {
  const { currentData: raw, isError, error, refetch } = useGetAuthLogDetailQuery(id);
  const log = raw?.log || raw;
  let body;
  if (isError) {
    body = (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={refetch}>
            Tải lại
          </Button>
        }
      >
        Chưa tải được chi tiết. {errorText(error)}
      </Alert>
    );
  } else if (!log) {
    body = <CircularProgress size={24} />;
  } else {
    const ok = log.status === "success";
    body = (
      <div className="kit-stack">
        <Person user={log.user} name={userLabel(log)} sub={contactOf(log)} />
        <Facts
          rows={[
            ["Việc", ACTION_LABEL[log.action] || log.action],
            ["Kết quả", ok ? "Thành công" : "Thất bại"],
            ["Lúc", fmtDateTime(log.createdAt)],
            ["Vào từ", CHANNEL_LABEL[log.channel] || log.channel],
            ["Thiết bị", deviceOf(log.userAgent)],
            ["Địa chỉ IP", log.ip || "—"],
          ]}
        />
        {log.errorMessage ? <Alert severity="error">{log.errorMessage}</Alert> : null}
        <Fold>
          <Facts
            rows={[
              ["Mã trả về", log.statusCode || "—"],
              ["Đường dẫn", [log.method, log.path].filter(Boolean).join(" ") || "—"],
              ["Trình duyệt gửi lên", log.userAgent || "—"],
            ]}
          />
          <pre className="nd-pre" style={{ marginTop: 12 }}>
            {JSON.stringify(raw, null, 2)}
          </pre>
        </Fold>
      </div>
    );
  }
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Chi tiết lần truy cập</DialogTitle>
      <DialogContent>{body}</DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function AuthLogManagementPage() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [action, setAction] = useState("");
  const [channel, setChannel] = useState("");
  const [status, setStatus] = useState("");
  const [selectedId, setSelectedId] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setKeyword(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data, isFetching, isError, error, refetch } = useGetAuthLogsQuery({
    page,
    pageSize: PAGE_SIZE,
    keyword,
    action,
    channel,
    status,
  });
  const logs = data?.logs || [];
  const total = data?.total || 0;
  const failed = logs.filter((l) => l.status === "failed").length;
  const filtering = Boolean(searchInput || action || channel || status);
  const pickWith = (setter) => (v) => {
    setter(v);
    setPage(1);
  };
  const clear = () => {
    setSearchInput("");
    setAction("");
    setChannel("");
    setStatus("");
    setPage(1);
  };

  let body;
  if (isError) {
    body = <LoadError what="nhật ký" error={error} onRetry={refetch} />;
  } else if (!data) {
    body = <RowsLoading />;
  } else if (!logs.length) {
    body = (
      <Empty
        icon="manage_search"
        title={filtering ? "Không có lần nào khớp" : "Chưa có lần đăng nhập nào"}
        text={
          filtering
            ? "Thử bỏ bớt điều kiện lọc."
            : "Mỗi lần có người đăng nhập hoặc đăng ký sẽ hiện ở đây."
        }
      />
    );
  } else {
    body = (
      <>
        <div style={{ overflowX: "auto" }}>
          <table className="kit-table nd-stack" style={{ opacity: isFetching ? 0.6 : 1 }}>
            <thead>
              <tr>
                <th>Lúc</th>
                <th>Ai</th>
                <th>Việc</th>
                <th>Kết quả</th>
                <th>Vào từ</th>
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => {
                const ok = log.status === "success";
                const name = userLabel(log);
                const contact = contactOf(log);
                return (
                  <tr key={log._id}>
                    <td className="kit-num" style={{ whiteSpace: "nowrap" }}>
                      {fmtDateTime(log.createdAt)}
                    </td>
                    <td className="nd-wide" style={{ minWidth: 200 }}>
                      <Person
                        user={log.user}
                        size="sm"
                        name={name}
                        sub={contact !== name ? contact : null}
                      />
                    </td>
                    <td>{ACTION_LABEL[log.action] || log.action}</td>
                    <td>
                      <Tag tone={ok ? "good" : "bad"}>{ok ? "Thành công" : "Thất bại"}</Tag>
                      {!ok && log.errorMessage ? (
                        <div className="nd-sub">{log.errorMessage}</div>
                      ) : null}
                    </td>
                    <td>
                      {CHANNEL_LABEL[log.channel] || log.channel}
                      <div className="nd-sub kit-num">
                        {[deviceOf(log.userAgent), log.ip && `IP ${log.ip}`]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                    </td>
                    <td className="kit-end">
                      <Button
                        size="small"
                        variant="outlined"
                        color="inherit"
                        onClick={() => setSelectedId(log._id)}
                      >
                        Chi tiết
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager
          page={page}
          pageSize={PAGE_SIZE}
          shown={logs.length}
          total={total}
          unit="lần"
          onChange={setPage}
        />
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Mọi lần đăng nhập và đăng ký trên trang web, ứng dụng và trang quản trị."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Icon>refresh</Icon>}
            disabled={isFetching}
            onClick={() => refetch()}
          >
            Tải lại
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar onClear={filtering ? clear : undefined}>
          <SearchBox
            value={searchInput}
            onChange={setSearchInput}
            placeholder="Email, số điện thoại, IP, mã người dùng"
          />
          <Segments
            label="Kết quả"
            value={status}
            onChange={pickWith(setStatus)}
            options={[
              { value: "", label: "Tất cả" },
              { value: "success", label: "Thành công" },
              { value: "failed", label: "Thất bại" },
            ]}
          />
          <Pick
            label="Việc"
            value={action}
            onChange={pickWith(setAction)}
            options={[
              { value: "", label: "Tất cả" },
              { value: "login", label: "Đăng nhập" },
              { value: "register", label: "Đăng ký" },
            ]}
          />
          <Pick
            label="Vào từ"
            value={channel}
            onChange={pickWith(setChannel)}
            options={[
              { value: "", label: "Mọi nơi" },
              { value: "web", label: CHANNEL_LABEL.web },
              { value: "mobile", label: CHANNEL_LABEL.mobile },
              { value: "admin", label: CHANNEL_LABEL.admin },
            ]}
          />
        </FilterBar>
        {!status && logs.length > 0 && failed / logs.length >= 0.5 && failed >= 5 ? (
          <Alert
            severity="warning"
            action={
              <Button size="small" onClick={() => pickWith(setStatus)("failed")}>
                Xem lần thất bại
              </Button>
            }
          >
            Trang này có {failed} trên {logs.length} lần thất bại.
          </Alert>
        ) : null}
        <Section flush className="tl-card">
          {body}
        </Section>
      </div>
      <Footer />
      {selectedId ? <DetailDialog id={selectedId} onClose={() => setSelectedId("")} /> : null}
    </DashboardLayout>
  );
}
