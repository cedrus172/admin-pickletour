/* eslint-disable react/prop-types */
// src/layouts/AdminAvatarOptimizationPage.jsx — Thu nhỏ ảnh đại diện để trang tải nhanh
import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import Icon from "@mui/material/Icon";
import { Alert, Button } from "dreamspos/ui";
import { toast } from "react-toastify";
import {
  Empty,
  Facts,
  Fold,
  MoreMenu,
  PageTop,
  Section,
  Stats,
  SwitchRow,
  Tag,
  confirmDialog,
  fmtBytes,
  fmtDateTime,
  fmtDuration,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetAvatarOptimizationStatusQuery,
  useRunAvatarOptimizationCleanupMutation,
  useRunAvatarOptimizationSweepMutation,
} from "slices/adminApiSlice";
import { useVerifyQuery } from "slices/authApiSlice";
import { isStrictSuperAdminUser } from "utils/authz";
import { LoadError, LoadRows, Thumb, errorText } from "./noidung/parts";

const NEVER = "Chưa chạy lần nào";

function JobSection({ title, desc, job, result }) {
  return (
    <Section
      title={title}
      desc={desc}
      actions={
        <Tag tone={job?.running ? "warn" : "good"}>{job?.running ? "Đang chạy" : "Đang nghỉ"}</Tag>
      }
    >
      <div className="kit-stack">
        <Facts
          rows={[
            ["Kết quả lần gần nhất", result],
            ["Bắt đầu", fmtDateTime(job?.lastStartedAt, NEVER)],
            ["Kết thúc", fmtDateTime(job?.lastFinishedAt, "Chưa có")],
            job?.lastDurationMs > 0 && [
              "Mất",
              job.lastDurationMs < 1000 ? "dưới 1 giây" : fmtDuration(job.lastDurationMs / 1000),
            ],
          ]}
        />
        {job?.lastError ? <Alert severity="error">{job.lastError}</Alert> : null}
      </div>
    </Section>
  );
}

function UserList({ title, items, when, empty }) {
  return (
    <Section flush title={title}>
      {items?.length ? (
        <ul className="kit-list">
          {items.map((u) => {
            const at = u?.avatarOptimization?.optimizedAt || u?.updatedAt;
            return (
              <li
                key={u._id}
                className="kit-item ct-row ct-pic"
                style={{ "--ct": "40px minmax(0, 1fr)" }}
              >
                <Thumb src={u.avatar} icon="person" w={40} h={40} />
                <div>
                  <div className="kit-item-name">{u.name || u.nickname || "Chưa có tên"}</div>
                  <div className="kit-sub">
                    {[u.phone, at && `${when} ${fmtDateTime(at)}`].filter(Boolean).join(", ")}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty icon="account_circle" title={empty} />
      )}
    </Section>
  );
}

export default function AdminAvatarOptimizationPage() {
  const { data: verifyData } = useVerifyQuery();
  const currentUser = useMemo(() => {
    if (verifyData?.user && typeof verifyData.user === "object") return verifyData.user;
    return verifyData || null;
  }, [verifyData]);
  const isAllowed = useMemo(() => isStrictSuperAdminUser(currentUser), [currentUser]);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const { data, error, isFetching, refetch } = useGetAvatarOptimizationStatusQuery(undefined, {
    skip: !isAllowed,
    pollingInterval: autoRefresh ? 5000 : 0,
    refetchOnFocus: true,
    refetchOnReconnect: true,
  });
  const [runSweep, { isLoading: startingSweep }] = useRunAvatarOptimizationSweepMutation();
  const [runCleanup, { isLoading: startingCleanup }] = useRunAvatarOptimizationCleanupMutation();

  if (!isAllowed) return <Navigate to="/dashboard" replace />;

  const summary = data?.summary || {};
  const sweep = data?.jobs?.sweep || {};
  const cleanup = data?.jobs?.cleanup || {};
  const trash = data?.trash || {};
  const config = data?.config?.sweep || {};
  const samples = data?.samples || {};

  const handleSweep = async () => {
    try {
      const res = await runSweep().unwrap();
      if (res?.started) toast.success("Đã bắt đầu thu nhỏ ảnh");
      else toast.info("Việc thu nhỏ ảnh đang chạy rồi");
      await refetch();
    } catch (e) {
      toast.error(errorText(e, "Chưa chạy được việc thu nhỏ ảnh"));
    }
  };
  const handleCleanup = async () => {
    const ok = await confirmDialog({
      title: "Dọn thùng rác ảnh đại diện?",
      text: `Thùng rác đang có ${fmtNumber(trash.files)} tệp, nặng ${fmtBytes(
        trash.totalBytes || 0
      )}. Ảnh gốc đã quá hạn giữ sẽ bị xoá hẳn, không lấy lại được.`,
      confirm: "Dọn thùng rác",
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await runCleanup().unwrap();
      if (res?.started) toast.success("Đã bắt đầu dọn thùng rác");
      else toast.info("Việc dọn thùng rác đang chạy rồi");
      await refetch();
    } catch (e) {
      toast.error(errorText(e, "Chưa dọn được thùng rác"));
    }
  };

  let body;
  if (error && !data) {
    body = (
      <Section flush className="ct-flat">
        <LoadError what="tình trạng ảnh đại diện" error={error} onRetry={refetch} />
      </Section>
    );
  } else if (!data) {
    body = (
      <Section flush className="ct-flat">
        <LoadRows />
      </Section>
    );
  } else {
    body = (
      <>
        <Stats
          items={[
            { label: "Người có ảnh đại diện", value: fmtNumber(summary.totalAvatarUsers) },
            {
              label: "Chờ thu nhỏ",
              value: fmtNumber(summary.pendingUsers),
              tone: summary.pendingUsers ? "warn" : "",
            },
            { label: "Đã xử lý xong", value: fmtNumber(summary.upToDateUsers) },
            { label: "Đang dùng ảnh thu nhỏ", value: fmtNumber(summary.activeOptimizedUsers) },
            {
              label: "Trong thùng rác",
              value: `${fmtNumber(trash.files)} tệp`,
              note: fmtBytes(trash.totalBytes || 0),
            },
          ]}
        />
        <div className="ct-two">
          <JobSection
            title="Thu nhỏ ảnh"
            desc="Hệ thống tự chạy theo lịch, bạn chỉ cần bấm khi muốn làm ngay."
            job={sweep}
            result={
              sweep.lastResult
                ? `Xem ${fmtNumber(sweep.lastResult.processed)} người, thu nhỏ ${fmtNumber(
                    sweep.lastResult.optimized
                  )} ảnh`
                : "Chưa có"
            }
          />
          <JobSection
            title="Dọn thùng rác"
            desc={
              config.deleteOriginals
                ? "Ảnh gốc vào thùng rác sau khi đổi sang ảnh thu nhỏ."
                : "Ảnh gốc đang được giữ lại, không vào thùng rác."
            }
            job={cleanup}
            result={
              cleanup.lastResult
                ? `Đã xoá ${fmtNumber(cleanup.lastResult.removed)} tệp`
                : "Chưa có"
            }
          />
        </div>
        <div className="ct-two">
          <UserList
            title="Người đang chờ thu nhỏ ảnh"
            items={samples.pending}
            when="cập nhật"
            empty="Không còn ai chờ"
          />
          <UserList
            title="Người vừa được thu nhỏ ảnh"
            items={samples.recentOptimized}
            when="xong lúc"
            empty="Chưa có ảnh nào được thu nhỏ"
          />
        </div>
        <Section>
          <SwitchRow
            label="Tự cập nhật mỗi 5 giây"
            hint="Tắt nếu muốn số liệu đứng yên để đọc"
            checked={autoRefresh}
            onChange={setAutoRefresh}
          />
          <Fold>
            <Facts
              rows={[
                ["Chỉ xử lý ảnh nặng hơn", fmtBytes(config.thresholdBytes || 0)],
                ["Cạnh dài tối đa", `${fmtNumber(config.maxDimension)} điểm ảnh`],
                ["Chất lượng ảnh WebP", `${config.quality || 0}/100`],
                ["Chỉ thay khi nhẹ đi ít nhất", fmtBytes(config.minSavedBytes || 0)],
                ["Múi giờ chạy", config.timezone],
                ["Lý do chạy lần gần nhất", sweep.lastReason],
                ["Thư mục thùng rác", trash.root],
                ["Tệp cũ nhất", trash.oldestFileAt && fmtDateTime(trash.oldestFileAt)],
                ["Tệp mới nhất", trash.newestFileAt && fmtDateTime(trash.newestFileAt)],
              ]}
            />
          </Fold>
        </Section>
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Thu nhỏ ảnh đại diện nặng để web và app tải nhanh hơn. Người dùng không cần làm gì."
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={refetch}
              disabled={isFetching && !autoRefresh}
            >
              Tải lại
            </Button>
            <Button
              variant="contained"
              onClick={handleSweep}
              disabled={!data || startingSweep || Boolean(sweep.running)}
            >
              {sweep.running ? "Đang thu nhỏ…" : "Thu nhỏ ảnh ngay"}
            </Button>
            <MoreMenu
              items={[
                {
                  label: cleanup.running ? "Đang dọn thùng rác…" : "Dọn thùng rác ngay",
                  icon: "delete_sweep",
                  danger: true,
                  disabled: !data || startingCleanup || Boolean(cleanup.running),
                  onClick: handleCleanup,
                },
              ]}
            />
          </>
        }
      />
      <div className="kit-stack">{body}</div>
      <Footer />
    </DashboardLayout>
  );
}
