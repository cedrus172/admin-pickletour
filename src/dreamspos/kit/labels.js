// Tên tiếng Việt và tông màu cho các trạng thái máy chủ trả về bằng tiếng Anh.
const T = (label, tone = "default") => ({ label, tone });

export const TOURNAMENT_STATUS = {
  upcoming: T("Sắp diễn ra", "info"),
  ongoing: T("Đang diễn ra", "good"),
  finished: T("Đã kết thúc"),
};
export const MATCH_STATUS = {
  scheduled: T("Chưa đấu"),
  queued: T("Chờ sân", "info"),
  assigned: T("Đã gán sân", "info"),
  live: T("Đang đấu", "bad"),
  finished: T("Đã kết thúc", "good"),
};
export const BRACKET_TYPE = {
  group: T("Vòng bảng", "info"),
  round_robin: T("Vòng tròn", "info"),
  roundElim: T("Playoff", "warn"),
  knockout: T("Loại trực tiếp", "purple"),
  double_elim: T("Loại kép", "purple"),
  swiss: T("Thụy Sĩ", "info"),
  gsl: T("GSL", "info"),
};
// Trạng thái chung của tác vụ, phiên chạy, đơn từ
export const COMMON_STATUS = {
  pending: T("Đang chờ", "warn"),
  queued: T("Trong hàng chờ", "info"),
  waiting: T("Đang chờ", "warn"),
  scheduled: T("Đã hẹn giờ", "info"),
  processing: T("Đang xử lý", "info"),
  running: T("Đang chạy", "info"),
  active: T("Đang hoạt động", "good"),
  inactive: T("Không hoạt động"),
  live: T("Đang phát", "bad"),
  ready: T("Sẵn sàng", "good"),
  idle: T("Đang rảnh"),
  busy: T("Đang bận", "warn"),
  done: T("Hoàn tất", "good"),
  completed: T("Hoàn tất", "good"),
  success: T("Thành công", "good"),
  succeeded: T("Thành công", "good"),
  ok: T("Tốt", "good"),
  sent: T("Đã gửi", "good"),
  approved: T("Đã duyệt", "good"),
  rejected: T("Từ chối", "bad"),
  cancelled: T("Đã huỷ"),
  canceled: T("Đã huỷ"),
  skipped: T("Bỏ qua"),
  failed: T("Thất bại", "bad"),
  error: T("Lỗi", "bad"),
  expired: T("Hết hạn"),
  stopped: T("Đã dừng"),
  paused: T("Tạm dừng", "warn"),
  enabled: T("Đang bật", "good"),
  disabled: T("Đang tắt"),
  online: T("Trực tuyến", "good"),
  offline: T("Mất kết nối", "bad"),
  draft: T("Bản nháp"),
  published: T("Đã đăng", "good"),
  hidden: T("Đang ẩn"),
  unknown: T("Chưa rõ"),
};

export const statusOf = (map, value) => {
  const key = String(value ?? "").trim();
  return map[key] || COMMON_STATUS[key.toLowerCase()] || T(key || "Chưa rõ");
};
