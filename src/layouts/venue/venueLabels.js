// Nhãn trạng thái dùng chung cho cụm sân và lượt đặt sân
export const VENUE_STATUS = {
  active: { label: "Đang mở", tone: "good" },
  pending: { label: "Chờ duyệt", tone: "warn" },
  suspended: { label: "Tạm khoá", tone: "bad" },
};

export const BOOKING_STATUS = {
  pending: { label: "Chờ thanh toán", tone: "warn" },
  awaiting_approval: { label: "Chờ duyệt chuyển khoản", tone: "warn" },
  confirmed: { label: "Đã xác nhận", tone: "good" },
  completed: { label: "Hoàn tất", tone: "info" },
  cancelled: { label: "Đã huỷ", tone: "default" },
  no_show: { label: "Khách không đến", tone: "bad" },
};

export const PAY_STATUS = {
  Paid: { label: "Đã thu", tone: "good" },
  Unpaid: { label: "Chưa thu", tone: "default" },
};

export const optionsOf = (map) => [
  { value: "", label: "Tất cả" },
  ...Object.entries(map).map(([value, { label }]) => ({ value, label })),
];

export const LOCK_TEXT =
  "Khách sẽ không thấy và không đặt được cụm sân này cho tới khi mở lại. Các lượt đã đặt vẫn giữ nguyên.";
