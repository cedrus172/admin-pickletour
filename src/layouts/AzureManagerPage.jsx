// Bật, tắt máy ảo Azure và xem chi phí từng tài khoản
/* eslint-disable react/prop-types */
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";

import { Alert, Button } from "dreamspos/ui";
import {
  Empty,
  Facts,
  Fold,
  PageTop,
  Section,
  Tag,
  confirmDialog,
  fmtDateTime,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetAzureVmStatusesQuery,
  useGetAzureBillingQuery,
  useToggleAzureVmMutation,
} from "slices/azureAdminApiSlice";
import { Bars, LoadError, Loading, errText } from "./settings/parts";

function formatCurrency(amount, currency = "USD") {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return "Chưa rõ";
  try {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(numeric);
  } catch (error) {
    return `${numeric.toFixed(2)} ${currency}`.trim();
  }
}

const CATEGORY = {
  compute: "Chạy máy ảo",
  storage: "Ổ đĩa và lưu trữ",
  network: "Mạng và địa chỉ IP",
  monitoring: "Theo dõi và nhật ký",
  backup: "Sao lưu",
  commitment: "Cam kết mua trước",
};

function powerOf(state) {
  const s = String(state || "unknown").toLowerCase();
  if (s.includes("starting")) return { label: "Đang bật", tone: "warn", moving: true };
  if (s.includes("deallocating") || s.includes("stopping"))
    return { label: "Đang tắt", tone: "warn", moving: true };
  if (s.includes("running")) return { label: "Đang chạy", tone: "good", running: true };
  if (s.includes("deallocated")) return { label: "Đã tắt" };
  if (s.includes("stopped"))
    return { label: "Đã dừng, vẫn tính tiền", tone: "warn" };
  if (s === "error") return { label: "Không đọc được trạng thái", tone: "bad" };
  return { label: "Chưa rõ" };
}

const costRows = (rows = [], currency = "USD") =>
  rows.map((r) => ({
    label: r.label,
    value: r.totalCost,
    text: formatCurrency(r.totalCost, currency),
    note: [
      r.serviceName,
      r.resourceGroup && `nhóm ${r.resourceGroup}`,
      r.sharePercent != null && `${r.sharePercent}% tổng chi phí`,
      r.itemCount != null && `${r.itemCount} dòng`,
    ]
      .filter(Boolean)
      .join(", "),
  }));

function VmCard({ vm, bill, billing, power, busy, onToggle }) {
  const currency = bill.currency || "USD";
  const categories = bill?.breakdown?.categories || [];
  return (
    <Section
      title={vm.label || "Chưa đặt tên"}
      desc={vm.vmName ? `Máy ảo ${vm.vmName}` : "Chưa khai tên máy ảo"}
      actions={
        <>
          <Tag tone={power.tone}>{power.label}</Tag>
          {power.running ? (
            <Button
              variant="outlined"
              color="error"
              disabled={busy}
              onClick={() => onToggle(vm, "deallocate")}
            >
              Tắt máy ảo
            </Button>
          ) : (
            <Button
              variant="outlined"
              color="inherit"
              disabled={busy || power.moving}
              onClick={() => onToggle(vm, "start")}
            >
              Bật máy ảo
            </Button>
          )}
        </>
      }
    >
      <span className="kit-sub">Chi phí kỳ này</span>
      <div className="ht-money">
        <strong>
          {bill.totalCost
            ? formatCurrency(bill.totalCost, currency)
            : billing
              ? "Đang tính…"
              : "Chưa có"}
        </strong>
        {bill.latestUsageAt ? (
          <span className="kit-sub">Azure cập nhật lúc {fmtDateTime(bill.latestUsageAt)}</span>
        ) : null}
      </div>
      {bill.error ? <Alert severity="warning">{bill.error}</Alert> : null}
      {categories.length && !bill.error ? (
        <div className="ht-sect">
          <Facts
            rows={categories.map((r) => [
              CATEGORY[r.key] || r.label,
              formatCurrency(r.totalCost, currency),
            ])}
          />
        </div>
      ) : null}
      <div className="ht-sect">
        <h6>Dịch vụ tốn nhiều nhất</h6>
        <Bars
          items={costRows(bill?.breakdown?.services, currency)}
          empty="Azure chưa trả chi tiết theo dịch vụ."
        />
      </div>
      <div className="ht-sect">
        <Fold title="Chi phí từng tài nguyên">
          <Bars
            items={costRows(bill?.breakdown?.resources, currency)}
            empty="Azure chưa trả chi tiết theo tài nguyên."
          />
          {bill.note ? <p className="kit-sub ht-sect">{bill.note}</p> : null}
          <p className="kit-sub">
            Đã cộng {bill.usageDetailCount || 0}/{bill.usageDetailLimit || 0} dòng sử dụng
            {bill.usageDetailLimitReached ? " đầu tiên, còn dòng chưa tính" : ""}.
          </p>
        </Fold>
      </div>
    </Section>
  );
}

export default function AzureManagerPage() {
  const vmsQ = useGetAzureVmStatusesQuery(undefined, { pollingInterval: 5000 });
  const billQ = useGetAzureBillingQuery();
  const vmsData = vmsQ.data;
  const [toggleVm, { isLoading: isToggling }] = useToggleAzureVmMutation();
  const [pendingActions, setPendingActions] = useState({});

  // Azure đã ghi nhận lệnh thì bỏ trạng thái tạm hiện trên trang
  useEffect(() => {
    if (vmsData?.vms) {
      setPendingActions((prev) => {
        const next = { ...prev };
        let changed = false;
        vmsData.vms.forEach((vm) => {
          const s = String(vm.powerState).toLowerCase();
          if (
            next[vm.accountId] &&
            (s.includes("starting") ||
              s.includes("deallocating") ||
              s.includes("running") ||
              s === "vm deallocated")
          ) {
            delete next[vm.accountId];
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }
  }, [vmsData]);

  const statuses = vmsData?.vms || [];
  const billing = billQ.data?.billing || [];

  const handleToggleVm = async (vm, action) => {
    const name = vm.label || vm.vmName;
    const yes = await confirmDialog(
      action === "start"
        ? {
            title: `Bật máy ảo “${name}”?`,
            text: "Azure tính tiền theo giờ từ lúc máy chạy. Thường mất một đến hai phút để máy sẵn sàng.",
            confirm: "Bật máy ảo",
          }
        : {
            title: `Tắt máy ảo “${name}”?`,
            text: "Việc đang chạy trên máy sẽ dừng ngay. Azure ngừng tính tiền máy, ổ đĩa và địa chỉ IP vẫn tính.",
            confirm: "Tắt máy ảo",
            danger: true,
          }
    );
    if (!yes) return;
    setPendingActions((prev) => ({
      ...prev,
      [vm.accountId]: action === "start" ? "VM starting" : "VM deallocating",
    }));
    try {
      await toggleVm({ accountId: vm.accountId, action }).unwrap();
      toast.success(action === "start" ? `Đang bật “${name}”.` : `Đang tắt “${name}”.`);
      vmsQ.refetch();
    } catch (err) {
      toast.error(
        `Chưa ${action === "start" ? "bật" : "tắt"} được “${name}”. ${errText(err)}`
      );
      setPendingActions((prev) => {
        const next = { ...prev };
        delete next[vm.accountId];
        return next;
      });
    }
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Bật, tắt máy ảo xử lý video và xem chi phí. Trạng thái tự cập nhật 5 giây một lần."
        actions={
          <>
            <Button
              variant="outlined"
              color="inherit"
              onClick={() => {
                vmsQ.refetch();
                billQ.refetch();
              }}
              disabled={vmsQ.isLoading || billQ.isFetching || isToggling}
            >
              {billQ.isFetching && !billQ.isLoading ? "Đang tải…" : "Tải lại"}
            </Button>
            <Button component={Link} to="/admin/azure-config" variant="outlined" color="inherit">
              Tài khoản và khoá
            </Button>
          </>
        }
      />
      <div className="kit-stack ht">
        {vmsQ.isLoading ? (
          <Section>
            <Loading rows={2} height={140} />
          </Section>
        ) : vmsQ.isError && !vmsData ? (
          <Section>
            <LoadError
              title="Chưa đọc được máy ảo"
              error={vmsQ.error}
              onRetry={vmsQ.refetch}
              busy={vmsQ.isFetching}
            />
          </Section>
        ) : !statuses.length ? (
          <Section>
            <Empty
              icon="cloud"
              title="Chưa có máy ảo nào"
              text="Khai tài khoản Azure và bật “Chạy máy ảo xử lý video” thì máy sẽ hiện ở đây."
              action={
                <Button component={Link} to="/admin/azure-config" variant="outlined" color="inherit">
                  Khai tài khoản Azure
                </Button>
              }
            />
          </Section>
        ) : (
          <>
            {vmsQ.isError ? (
              <Alert severity="warning">
                Không cập nhật được trạng thái máy ảo, đang hiện lần đọc trước. {errText(vmsQ.error)}
              </Alert>
            ) : null}
            {billQ.isError ? (
              <Alert severity="warning">Chưa lấy được chi phí. {errText(billQ.error)}</Alert>
            ) : null}
            <div className="ht-vm">
              {statuses.map((vm, index) => {
                const power = powerOf(pendingActions[vm.accountId] || vm.powerState);
                return (
                  <VmCard
                    key={vm.accountId || index}
                    vm={vm}
                    bill={billing.find((b) => b.accountId === vm.accountId) || {}}
                    billing={billQ.isLoading}
                    power={power}
                    busy={power.moving || isToggling}
                    onToggle={handleToggleVm}
                  />
                );
              })}
            </div>
          </>
        )}
        <Section title="Vì sao tắt máy rồi vẫn có chi phí">
          <p className="kit-sub">
            Số tiền là tổng từ đầu kỳ do Azure trả về và thường chậm vài giờ. Ổ đĩa, địa chỉ IP công cộng
            và lưu lượng mạng vẫn tính tiền khi máy ảo đã tắt.
          </p>
          <Fold title="Nhật ký chạy trên máy ảo">
            <p className="kit-sub">
              Chưa dùng được: phần xem nhật ký trực tiếp qua SSH của máy ảo chưa được nối.
            </p>
          </Fold>
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
