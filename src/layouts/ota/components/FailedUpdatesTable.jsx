/* eslint-disable react/prop-types */
import { Empty, Section, Tag, fmtDateTime } from "dreamspos/kit";
import { useGetOtaAnalyticsQuery } from "../../../slices/otaApiSlice";
import { LoadError, Loading } from "../../settings/parts";

export default function FailedUpdatesTable({ platform }) {
  const { data, isLoading, error, isFetching, refetch } = useGetOtaAnalyticsQuery({
    platform,
    days: 7,
  });
  const failed = data?.failedUpdates || [];
  return (
    <Section
      title="Máy cập nhật lỗi"
      desc={failed.length ? `${failed.length} lượt gần nhất trong 7 ngày` : "7 ngày qua"}
      flush
    >
      {isLoading ? (
        <div className="ht-bar">
          <Loading rows={4} />
        </div>
      ) : error && !data ? (
        <LoadError
          title="Chưa tải được danh sách lỗi"
          error={error}
          onRetry={refetch}
          busy={isFetching}
        />
      ) : !failed.length ? (
        <Empty icon="task_alt" title="Không có máy nào lỗi" />
      ) : (
        <div className="kit-list ht-tall">
          {failed.map((x) => (
            <div className="kit-item" key={x._id || x.eventId}>
              <span className="ht-two">
                <strong>
                  {[x.deviceInfo?.brand, x.deviceInfo?.model].filter(Boolean).join(" ") ||
                    x.deviceInfo?.deviceId ||
                    "Không rõ máy"}
                </strong>
                <small>{x.errorMessage || x.message || "Không có mô tả lỗi"}</small>
                <small title={x.bundleId}>
                  App {x.targetAppVersion || "không rõ"}, {fmtDateTime(x.createdAt)}
                </small>
              </span>
              <Tag tone={x.status === "recovered" ? "warn" : "bad"}>
                {x.status === "recovered" ? "Đã quay về bản cũ" : "Lỗi"}
              </Tag>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
