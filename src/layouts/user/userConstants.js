// Hằng số và phép kiểm tra quyền của trang quản lý người dùng.
export const PROVINCES = [
  "An Giang",
  "Bà Rịa-Vũng Tàu",
  "Bạc Liêu",
  "Bắc Giang",
  "Bắc Kạn",
  "Bắc Ninh",
  "Bến Tre",
  "Bình Dương",
  "Bình Định",
  "Bình Phước",
  "Bình Thuận",
  "Cà Mau",
  "Cao Bằng",
  "Cần Thơ",
  "Đà Nẵng",
  "Đắk Lắk",
  "Đắk Nông",
  "Điện Biên",
  "Đồng Nai",
  "Đồng Tháp",
  "Gia Lai",
  "Hà Giang",
  "Hà Nam",
  "Hà Nội",
  "Hà Tĩnh",
  "Hải Dương",
  "Hải Phòng",
  "Hậu Giang",
  "Hòa Bình",
  "Hưng Yên",
  "Khánh Hòa",
  "Kiên Giang",
  "Kon Tum",
  "Lai Châu",
  "Lâm Đồng",
  "Lạng Sơn",
  "Lào Cai",
  "Long An",
  "Nam Định",
  "Nghệ An",
  "Ninh Bình",
  "Ninh Thuận",
  "Phú Thọ",
  "Phú Yên",
  "Quảng Bình",
  "Quảng Nam",
  "Quảng Ngãi",
  "Quảng Ninh",
  "Quảng Trị",
  "Sóc Trăng",
  "Sơn La",
  "Tây Ninh",
  "Thái Bình",
  "Thái Nguyên",
  "Thanh Hóa",
  "Thừa Thiên Huế",
  "Tiền Giang",
  "TP Hồ Chí Minh",
  "Trà Vinh",
  "Tuyên Quang",
  "Vĩnh Long",
  "Vĩnh Phúc",
  "Yên Bái",
];
const PROVINCES_SET = new Set(PROVINCES);

export const GENDERS = ["male", "female", "unspecified", "other"];
export const GENDER_LABEL = {
  unspecified: "Chưa khai",
  male: "Nam",
  female: "Nữ",
  other: "Khác",
};

export const KYC_STATUS = {
  unverified: { label: "Chưa gửi", tone: "default" },
  pending: { label: "Chờ duyệt", tone: "warn" },
  verified: { label: "Đã xác minh", tone: "good" },
  rejected: { label: "Từ chối", tone: "bad" },
};

const ROLE_LABEL = {
  user: "Người dùng",
  referee: "Trọng tài",
  courtOwner: "Chủ sân",
  admin: "Quản trị viên",
};
export const roleText = (r) => ROLE_LABEL[r] || ROLE_LABEL.user;

const normalizeRole = (r) =>
  String(r || "")
    .trim()
    .toLowerCase();
export const isSuperAdminUser = (u) => {
  if (u?.isSuperUser || u?.isSuperAdmin) return true;
  const roles = [...(Array.isArray(u?.roles) ? u.roles : []), u?.role].map(normalizeRole);
  return roles.includes("superadmin") || roles.includes("superuser");
};

// Chấm trình toàn quốc: phạm vi chấm có đủ mọi tỉnh
export const isFullEvaluator = (u) => {
  const list = u?.evaluator?.gradingScopes?.provinces;
  if (!Array.isArray(list)) return false;
  return new Set(list.filter((p) => PROVINCES_SET.has(p))).size === PROVINCES.length;
};

// Các nhãn vai trò, quyền để quét nhanh trong danh sách
export const roleTags = (u) =>
  [
    isSuperAdminUser(u)
      ? { label: "Quản trị cấp cao", tone: "purple" }
      : {
          label: roleText(u?.role),
          tone: { admin: "purple", referee: "info", courtOwner: "info" }[u?.role] || "default",
        },
    isFullEvaluator(u) && { label: "Chấm trình toàn quốc", tone: "info" },
    u?.isCoach && { label: "Huấn luyện viên", tone: "info" },
    u?.isCommentator && { label: "Bình luận viên", tone: "info" },
    u?.storyPermanent && { label: "Story vĩnh viễn", tone: "info" },
  ].filter(Boolean);
