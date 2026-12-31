// Chữ tiếng Việt cho lịch sử gửi thông báo đẩy
export const PUSH_STATUS = {
  queued: { label: "Đang chờ", tone: "warn" },
  running: { label: "Đang gửi", tone: "info" },
  completed: { label: "Đã gửi xong", tone: "good" },
  failed: { label: "Gửi lỗi", tone: "bad" },
  skipped: { label: "Không gửi", tone: "default" },
};
export const PUSH_SOURCE = {
  system_event: "Hệ thống tự gửi",
  admin_broadcast: "Quản trị gửi nhiều người",
  admin_direct: "Quản trị gửi một người",
};
export const PUSH_PLATFORM = { ios: "iPhone, iPad", android: "Android", web: "Web", unknown: "Không rõ" };

const EVENTS = {
  TOURNAMENT_COUNTDOWN: "Nhắc giải sắp diễn ra",
  TOURNAMENT_SCHEDULE_UPDATED: "Lịch giải thay đổi",
  TOURNAMENT_CREATED: "Có giải mới",
  TOURNAMENT_MATCH_SKILL: "Giải mới hợp trình",
  TOURNAMENT_OPEN_REG: "Mở đăng ký giải",
  TOURNAMENT_REFEREE_ADDED: "Thêm trọng tài vào giải",
  TOURNAMENT_REFEREE_REMOVED: "Gỡ trọng tài khỏi giải",
  MATCH_START_SOON: "Trận sắp bắt đầu",
  MATCH_RESULT_FINAL: "Kết quả trận",
  MATCH_WENT_LIVE: "Trận đang phát trực tiếp",
  MATCH_COURT_ASSIGNED: "Trận được xếp sân",
  KYC_APPROVED: "Duyệt danh tính",
  KYC_REJECTED: "Từ chối danh tính",
  INVITE_SENT: "Mời đánh cặp",
  INVITE_ACCEPTED: "Nhận lời đánh cặp",
  SYSTEM_BROADCAST: "Thông báo chung",
  USER_DIRECT_BROADCAST: "Thông báo riêng",
  RANK_MILESTONE: "Đạt mốc xếp hạng",
  RANK_MOVED: "Thay đổi thứ hạng",
  REGISTRATION_PAYMENT_PAID: "Đã nhận lệ phí",
  REGISTRATION_WAITLIST_PROMOTED: "Lên danh sách chính",
  MLP_TEAM_WAITLIST_PROMOTED: "Đội lên danh sách chính",
  GROUP_SLOT_ASSIGNED: "Xếp vào bảng đấu",
  PLAYER_EVALUATED: "Được chấm trình",
  GROUP_STAGE_RESULT: "Kết quả vòng bảng",
  GROUP_STAGE_NEXT_OPPONENT: "Đối thủ tiếp theo",
  SUPPORT_NEW_TICKET: "Yêu cầu hỗ trợ mới",
  SUPPORT_STAFF_REPLIED: "Hỗ trợ đã trả lời",
  SUPPORT_TICKET_CLOSED: "Đóng yêu cầu hỗ trợ",
};
// Máy chủ lọc đúng nguyên mã loại; riêng mã xếp bảng được lưu bằng chữ thường
export const PUSH_EVENTS = Object.keys(EVENTS).map((k) =>
  k === "GROUP_SLOT_ASSIGNED" ? k.toLowerCase() : k
);
export const eventLabel = (name) =>
  EVENTS[String(name || "").toUpperCase()] || name || "Không rõ loại";

const ERRORS = {
  DeviceNotRegistered: "Máy đã gỡ app hoặc tắt thông báo",
  MessageRateExceeded: "Gửi quá nhanh tới một máy",
  MessageTooBig: "Nội dung quá dài",
  MismatchSenderId: "Sai cấu hình Firebase",
  InvalidCredentials: "Khoá gửi thông báo không hợp lệ",
  ticket_error: "Dịch vụ gửi từ chối, không rõ lý do",
  receipt_error: "Không tới máy, không rõ lý do",
};
export const pushErrorLabel = (e) => ERRORS[e] || e || "Không rõ";

const SKIP = {
  system_push_disabled: "Thông báo đẩy đang tắt trong Cài đặt hệ thống",
  empty_audience: "Không có người nhận phù hợp",
  all_audience_already_notified: "Mọi người nhận đều đã nhận thông báo này",
  no_active_tokens: "Người nhận chưa có máy nào bật thông báo",
};
export function skipReason(d) {
  if (d?.status !== "skipped") return "";
  const note = String(d?.note || "").trim();
  if (note) return SKIP[note] || note;
  if (Number(d?.target?.audienceCount || 0) <= 0) return SKIP.empty_audience;
  if (Number(d?.summary?.tokens || 0) <= 0)
    return "Không có máy nào nhận được, hoặc đã nhận trước đó";
  return "Hệ thống bỏ qua lượt này";
}
