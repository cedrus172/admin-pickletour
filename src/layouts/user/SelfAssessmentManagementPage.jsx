// Kết quả tự chấm trình cũ, chưa có người chấm: kiểm tra và đưa về 0.
import { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import { Button } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  PageTop,
  SearchBox,
  Section,
  Stats,
  confirmDialog,
  fmtDateTime,
  fmtNumber,
  fmtRating,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useGetSelfAssessmentsQuery, useResetSelfAssessmentsMutation } from "slices/adminApiSlice";
import { LoadError, Pager, Person, RowsLoading, errorText } from "./ndShared";

const PAGE_SIZE = 20;
const displayName = (user = {}) =>
  user.nickname || user.name || user.phone || user.email || "Chưa có tên";

export default function SelfAssessmentManagementPage() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [keyword, setKeyword] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setKeyword(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data, isFetching, isError, error, refetch } = useGetSelfAssessmentsQuery({
    page,
    pageSize: PAGE_SIZE,
    keyword,
  });
  const [resetSelfAssessments, { isLoading: resetting }] = useResetSelfAssessmentsMutation();

  const users = data?.users || [];
  const total = data?.total || 0;
  const summary = data?.summary || {};

  const handleReset = async (user) => {
    const ok = await confirmDialog({
      title: user
        ? `Đưa điểm của ${displayName(user)} về 0?`
        : `Đưa điểm của ${fmtNumber(total)} người về 0?`,
      text: `${
        user ? "Điểm tự chấm" : keyword ? `Mọi người khớp "${keyword}"` : "Mọi người tự chấm mà chưa có người chấm"
      } sẽ về 0 cả đơn lẫn đôi. Không tự khôi phục được.`,
      confirm: "Đưa về 0",
      danger: true,
      typeToConfirm: user ? undefined : String(total),
    });
    if (!ok) return;
    try {
      const res = await resetSelfAssessments({
        ...(user ? { userIds: [user._id] } : {}),
        ...(keyword && !user ? { keyword } : {}),
      }).unwrap();
      toast.success(`Đã đưa về 0: ${res?.reset ?? 0} trên ${res?.matched ?? 0} người`);
      await refetch();
    } catch (err) {
      toast.error(errorText(err, "Chưa đưa điểm về 0 được"));
    }
  };

  let body;
  if (isError) {
    body = <LoadError what="danh sách tự chấm" error={error} onRetry={refetch} />;
  } else if (!data) {
    body = <RowsLoading />;
  } else if (!users.length) {
    body = (
      <Empty
        icon={keyword ? "person_search" : "task_alt"}
        title={keyword ? "Không tìm thấy ai" : "Không còn ai cần xử lý"}
        text={
          keyword
            ? "Thử gõ ngắn hơn hoặc xoá chữ đang tìm."
            : "Mọi người tự chấm trình đều đã có quản trị hoặc người chấm trình xem lại."
        }
      />
    );
  } else {
    body = (
      <>
        <div style={{ overflowX: "auto" }}>
          <table className="kit-table" style={{ opacity: isFetching ? 0.6 : 1 }}>
            <thead>
              <tr>
                <th>Vận động viên</th>
                <th>Liên hệ</th>
                <th>Điểm đang dùng</th>
                <th>Tự chấm gần nhất</th>
                <th aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              {users.map((row) => {
                const user = row.user || {};
                const ranking = row.ranking || {};
                const self = row.selfAssessment || {};
                return (
                  <tr key={user._id || ranking._id}>
                    <td>
                      <Person user={user} name={displayName(user)} sub={user.province} />
                    </td>
                    <td>
                      <div className="kit-num">{user.phone || "—"}</div>
                      {user.email ? <div className="nd-sub">{user.email}</div> : null}
                    </td>
                    <td className="kit-num">
                      Đơn {fmtRating(ranking.single, "0")}
                      <br />
                      Đôi {fmtRating(ranking.double, "0")}
                    </td>
                    <td className="kit-num">
                      Đơn {fmtRating(self.singleLevel, "0")}, đôi {fmtRating(self.doubleLevel, "0")}
                      <div className="nd-sub">
                        {fmtDateTime(self.scoredAt || ranking.lastAssessmentAt)}
                      </div>
                    </td>
                    <td className="kit-end">
                      <Button
                        size="small"
                        color="error"
                        variant="outlined"
                        disabled={resetting}
                        onClick={() => handleReset(user)}
                      >
                        Đưa về 0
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
          shown={users.length}
          total={total}
          unit="người"
          onChange={setPage}
        />
      </>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Tính năng tự chấm trình đã tắt. Đây là điểm tự chấm cũ, chưa được quản trị hay người chấm trình xem lại."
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
        <Stats
          items={[
            {
              label: "Người cần xử lý",
              value: data ? fmtNumber(total) : "—",
              tone: total ? "warn" : undefined,
              note: keyword ? "Theo từ khoá đang tìm" : "Tự chấm mà chưa ai chấm lại",
            },
            { label: "Điểm đơn trung bình", value: fmtRating(summary.avgSingle) },
            { label: "Điểm đôi trung bình", value: fmtRating(summary.avgDouble) },
          ]}
        />
        <FilterBar
          onClear={keyword ? () => setSearchInput("") : undefined}
          end={
            <Button
              variant="outlined"
              color="error"
              disabled={resetting || total === 0}
              onClick={() => handleReset()}
            >
              {keyword ? "Đưa kết quả đang tìm về 0" : "Đưa tất cả về 0"}
            </Button>
          }
        >
          <SearchBox
            value={searchInput}
            onChange={setSearchInput}
            placeholder="Tên, số điện thoại, email"
          />
        </FilterBar>
        <Section flush className="tl-card">
          {body}
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
