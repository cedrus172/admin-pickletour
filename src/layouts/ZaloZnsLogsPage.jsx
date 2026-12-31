// Nhật ký gửi mã OTP qua Zalo và mở lại lượt gửi cho người bị khoá
import { useState } from "react";
import { toast } from "react-toastify";

import { Button, Pagination } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  PageTop,
  Pick,
  SearchBox,
  Section,
  Stats,
  Tag,
  fmtDateTime,
  fmtNumber,
  promptDialog,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetZaloZnsLogsQuery, useResetPhoneOtpMutation } from "slices/settingsApiSlice";
import { LoadError, Loading, errText } from "./settings/parts";

const PURPOSE_LABEL = {
  register: "Đăng ký",
  activate: "Kích hoạt số điện thoại",
  change_old: "Đổi số điện thoại",
  change_new: "Đổi số điện thoại",
  reset: "Quên mật khẩu",
  login: "Đăng nhập",
  test: "Gửi thử",
};

export default function ZaloZnsLogsPage() {
  const [page, setPage] = useState(1);
  const [phone, setPhone] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [status, setStatus] = useState("");
  const [purpose, setPurpose] = useState("");

  const { data, error, isLoading, isFetching, refetch } = useGetZaloZnsLogsQuery({
    page,
    limit: 30,
    phone,
    status,
    purpose,
  });
  const [resetOtp, { isLoading: resetting }] = useResetPhoneOtpMutation();

  const filter = (setter) => (v) => {
    setPage(1);
    setter(v);
  };
  const search = (v) => {
    setPhoneInput(v);
    if (!v) filter(setPhone)("");
  };

  const handleResetOtp = async (value) => {
    const p = await promptDialog({
      title: "Mở lại lượt gửi OTP",
      text: "Dùng khi người dùng bị báo đã gửi quá nhiều lần trong ngày. Lượt gửi hôm nay của số này về 0 và họ xin mã mới được ngay. Các dòng nhật ký hôm nay của số này cũng bị xoá.",
      label: "Số điện thoại",
      value: value || phoneInput.trim(),
      placeholder: "0987654321",
      required: true,
      confirm: "Mở lại lượt gửi",
    });
    if (p === null) return;
    try {
      const r = await resetOtp(p.trim()).unwrap();
      toast.success(
        r?.deleted
          ? `Đã mở lại lượt gửi cho ${p.trim()}, xoá ${r.deleted} dòng nhật ký hôm nay.`
          : `Đã mở lại lượt gửi cho ${p.trim()}.`
      );
      refetch();
    } catch (e) {
      toast.error(errText(e, "Chưa mở lại được lượt gửi OTP."));
    }
  };

  const items = data?.items || [];
  const pages = data?.pages || 1;
  const stats = data?.stats || {};
  const filtering = Boolean(phone || status || purpose || phoneInput);

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Xem mã OTP đã tới Zalo của người dùng chưa, và mở lại lượt gửi cho người bị khoá."
        actions={
          <Button variant="contained" onClick={() => handleResetOtp()} disabled={resetting}>
            {resetting ? "Đang mở…" : "Mở lại lượt gửi OTP"}
          </Button>
        }
      />
      <div className="kit-stack ht">
        <Stats
          items={[
            {
              label: "Gửi được hôm nay",
              value: isLoading ? "…" : fmtNumber(stats.sentToday),
              onClick: () => filter(setStatus)(status === "success" ? "" : "success"),
              active: status === "success",
            },
            {
              label: "Thất bại hôm nay",
              value: isLoading ? "…" : fmtNumber(stats.failedToday),
              tone: stats.failedToday > 0 ? "bad" : undefined,
              onClick: () => filter(setStatus)(status === "failed" ? "" : "failed"),
              active: status === "failed",
            },
            {
              label: filtering ? "Số dòng khớp bộ lọc" : "Tổng số lần gửi",
              value: isLoading ? "…" : fmtNumber(data?.total),
            },
          ]}
        />
        <FilterBar
          onClear={
            filtering
              ? () => {
                  setPage(1);
                  setPhone("");
                  setPhoneInput("");
                  setStatus("");
                  setPurpose("");
                }
              : null
          }
          end={
            <Button variant="outlined" color="inherit" onClick={refetch} disabled={isFetching}>
              {isFetching ? "Đang tải…" : "Tải lại"}
            </Button>
          }
        >
          <SearchBox
            value={phoneInput}
            onChange={search}
            onEnter={() => filter(setPhone)(phoneInput.trim())}
            placeholder="Số điện thoại, bấm Enter"
          />
          <Pick
            label="Kết quả"
            value={status}
            onChange={filter(setStatus)}
            options={[
              { value: "", label: "Tất cả" },
              { value: "success", label: "Gửi được" },
              { value: "failed", label: "Thất bại" },
            ]}
          />
          <Pick
            label="Dùng để"
            value={purpose}
            onChange={filter(setPurpose)}
            options={[
              { value: "", label: "Tất cả" },
              { value: "register", label: "Đăng ký" },
              { value: "activate", label: "Kích hoạt số điện thoại" },
              { value: "reset", label: "Quên mật khẩu" },
              { value: "test", label: "Gửi thử" },
            ]}
          />
        </FilterBar>
        <Section flush>
          {isLoading ? (
            <div className="ht-bar">
              <Loading rows={6} />
            </div>
          ) : error ? (
            <LoadError
              title="Chưa tải được nhật ký"
              error={error}
              onRetry={refetch}
              busy={isFetching}
            />
          ) : !items.length ? (
            <Empty
              icon="sms"
              title={filtering ? "Không có lần gửi nào khớp bộ lọc" : "Chưa gửi mã OTP nào"}
              text={
                filtering
                  ? "Đổi bộ lọc hoặc kiểm tra lại số điện thoại."
                  : "Mỗi lần hệ thống gửi mã qua Zalo sẽ hiện một dòng ở đây."
              }
            />
          ) : (
            <table className="kit-table ht-cards" aria-busy={isFetching}>
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Người nhận</th>
                  <th>Dùng để</th>
                  <th>Kết quả</th>
                  <th aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                {items.map((it) => {
                  const ok = it.status === "success";
                  return (
                    <tr key={it._id}>
                      <td className="ht-nowrap kit-num">{fmtDateTime(it.createdAt)}</td>
                      <td>
                        <span className="ht-two">
                          <strong className="kit-num">{it.phone}</strong>
                          <small>
                            {it.user
                              ? it.user.nickname || it.user.name || it.user.phone
                              : "Chưa có tài khoản"}
                          </small>
                        </span>
                      </td>
                      <td>{PURPOSE_LABEL[it.purpose] || it.purpose}</td>
                      <td className="ht-result">
                        <Tag tone={ok ? "good" : "bad"}>{ok ? "Gửi được" : "Thất bại"}</Tag>
                        {ok && it.tranId ? (
                          <small className="kit-sub">Mã giao dịch {it.tranId}</small>
                        ) : null}
                        {!ok && it.error ? <small className="kit-sub">{it.error}</small> : null}
                      </td>
                      <td className="kit-end ht-nowrap">
                        <button
                          type="button"
                          className="kit-link"
                          onClick={() => handleResetOtp(it.phone)}
                        >
                          Mở lại lượt gửi
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {pages > 1 ? (
            <div className="kit-pager">
              <span>
                Trang {page}/{pages}
              </span>
              <Pagination count={pages} page={page} onChange={(_, p) => setPage(p)} size="small" />
            </div>
          ) : null}
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
