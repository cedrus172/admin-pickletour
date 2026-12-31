// src/layouts/match/AdminMatchRatingPanel.jsx
// Điểm trình của từng VĐV trước và sau khi tính trận này.
import PropTypes from "prop-types";
import { Skeleton } from "dreamspos/ui";
import { Empty, fmtDateTime } from "dreamspos/kit";

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const point = (v) => (isNum(v) ? v.toFixed(3) : "—");
const percent = (v, digits = 0) =>
  isNum(v) ? `${(v * 100).toFixed(digits)}%` : "—";
const KIND = { singles: "Đơn", single: "Đơn", doubles: "Đôi", double: "Đôi" };
const result = (v) => {
  if (v === 1) return "Thắng";
  if (v === 0) return "Thua";
  return isNum(v) ? String(v) : "—";
};

export default function AdminMatchRatingPanel({ rows }) {
  if (!rows) {
    return (
      <div className="md-note" aria-busy="true">
        <Skeleton height={36} />
        <Skeleton height={36} />
      </div>
    );
  }
  if (!rows.length) {
    return (
      <Empty
        icon="trending_flat"
        title="Trận này chưa làm thay đổi điểm trình"
        text="Sau khi tính điểm trình, mức cộng trừ của từng VĐV sẽ hiện ở đây."
      />
    );
  }
  const list = [...rows].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  return (
    <table className="kit-table">
      <thead>
        <tr>
          <th>VĐV</th>
          <th>Loại điểm</th>
          <th className="kit-end">Trước</th>
          <th className="kit-end">Thay đổi</th>
          <th className="kit-end">Sau</th>
          <th>Kết quả</th>
          <th className="kit-end" title="Khả năng thắng ước tính trước trận">
            Dự đoán thắng
          </th>
          <th className="kit-end" title="Mức chắc chắn của điểm trình, trước và sau trận">
            Độ tin cậy
          </th>
          <th className="kit-end" title="Phần cộng thêm nhờ cách biệt tỉ số">
            Thưởng cách biệt
          </th>
          <th>Lúc tính</th>
        </tr>
      </thead>
      <tbody>
        {list.map((r) => (
          <tr key={r._id}>
            <td>
              {r.user?.nickname || r.user?.name || "Tài khoản đã xoá"}
              {r.user?.nickname && r.user?.name && r.user.name !== r.user.nickname ? (
                <div className="kit-sub">{r.user.name}</div>
              ) : null}
            </td>
            <td>{KIND[r.kind] || r.kind || "—"}</td>
            <td className="kit-end kit-num">{point(r.before)}</td>
            <td
              className="kit-end kit-num"
              style={{
                fontWeight: 700,
                color: isNum(r.delta) && r.delta < 0 ? "var(--kit-bad)" : "var(--kit-good)",
              }}
            >
              {isNum(r.delta) ? `${r.delta >= 0 ? "+" : ""}${r.delta.toFixed(3)}` : "—"}
            </td>
            <td className="kit-end kit-num">{point(r.after)}</td>
            <td>{result(r.score)}</td>
            <td className="kit-end kit-num">{percent(r.expected, 1)}</td>
            <td className="kit-end kit-num">
              {isNum(r.reliabilityBefore) || isNum(r.reliabilityAfter)
                ? `${percent(r.reliabilityBefore)} đến ${percent(r.reliabilityAfter)}`
                : "—"}
            </td>
            <td className="kit-end kit-num">{percent(r.marginBonus)}</td>
            <td className="kit-num">{fmtDateTime(r.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

AdminMatchRatingPanel.propTypes = {
  rows: PropTypes.arrayOf(
    PropTypes.shape({
      _id: PropTypes.string.isRequired,
      user: PropTypes.shape({ name: PropTypes.string, nickname: PropTypes.string }),
      kind: PropTypes.string,
      before: PropTypes.number,
      delta: PropTypes.number,
      after: PropTypes.number,
      expected: PropTypes.number, // 0..1
      score: PropTypes.number,
      reliabilityBefore: PropTypes.number, // 0..1
      reliabilityAfter: PropTypes.number, // 0..1
      marginBonus: PropTypes.number, // 0..1
      createdAt: PropTypes.string,
    })
  ),
};
AdminMatchRatingPanel.defaultProps = { rows: undefined };
