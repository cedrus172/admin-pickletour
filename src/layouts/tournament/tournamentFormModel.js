// Phần dữ liệu của biểu mẫu giải: giá trị mặc định, đọc giải từ máy chủ vào biểu mẫu, dựng gói gửi đi,
// kiểm tra trước khi lưu. Không có giao diện ở đây để tạo mới và sửa luôn gửi cùng một kiểu dữ liệu.
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import utc from "dayjs/plugin/utc";

dayjs.extend(customParseFormat);
dayjs.extend(utc);

/* ===== 63 tỉnh/thành Việt Nam ===== */
export const VN_PROVINCES = [
  "Hà Nội",
  "TP. Hồ Chí Minh",
  "Hải Phòng",
  "Đà Nẵng",
  "Cần Thơ",
  "An Giang",
  "Bà Rịa - Vũng Tàu",
  "Bắc Giang",
  "Bắc Kạn",
  "Bạc Liêu",
  "Bắc Ninh",
  "Bến Tre",
  "Bình Dương",
  "Bình Định",
  "Bình Phước",
  "Bình Thuận",
  "Cà Mau",
  "Cao Bằng",
  "Đắk Lắk",
  "Đắk Nông",
  "Điện Biên",
  "Đồng Nai",
  "Đồng Tháp",
  "Gia Lai",
  "Hà Giang",
  "Hà Nam",
  "Hà Tĩnh",
  "Hải Dương",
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
  "Trà Vinh",
  "Tuyên Quang",
  "Vĩnh Long",
  "Vĩnh Phúc",
  "Yên Bái",
];

export const SEPAY_BANKS = [
  { value: "Vietcombank", label: "Vietcombank - Ngân hàng TMCP Ngoại Thương Việt Nam" },
  { value: "VietinBank", label: "VietinBank - Ngân hàng TMCP Công thương Việt Nam" },
  { value: "MBBank", label: "MBBank - Ngân hàng TMCP Quân đội" },
  { value: "ACB", label: "ACB - Ngân hàng TMCP Á Châu" },
  { value: "VPBank", label: "VPBank - Ngân hàng TMCP Việt Nam Thịnh Vượng" },
  { value: "TPBank", label: "TPBank - Ngân hàng TMCP Tiên Phong" },
  { value: "MSB", label: "MSB - Ngân hàng TMCP Hàng Hải" },
  { value: "NamABank", label: "NamABank - Ngân hàng TMCP Nam Á" },
  { value: "LienVietPostBank", label: "LienVietPostBank - Ngân hàng TMCP Bưu Điện Liên Việt" },
  { value: "VietCapitalBank", label: "VietCapitalBank - Ngân hàng TMCP Bản Việt" },
  { value: "BIDV", label: "BIDV - Ngân hàng TMCP Đầu tư và Phát triển Việt Nam" },
  { value: "Sacombank", label: "Sacombank - Ngân hàng TMCP Sài Gòn Thương Tín" },
  { value: "VIB", label: "VIB - Ngân hàng TMCP Quốc tế Việt Nam" },
  { value: "HDBank", label: "HDBank - Ngân hàng TMCP Phát triển Thành phố Hồ Chí Minh" },
  { value: "SeABank", label: "SeABank - Ngân hàng TMCP Đông Nam Á" },
  { value: "GPBank", label: "GPBank - Ngân hàng TM TNHH MTV Dầu Khí Toàn Cầu" },
  { value: "PVcomBank", label: "PVcomBank - Ngân hàng TMCP Đại Chúng Việt Nam" },
  { value: "NCB", label: "NCB - Ngân hàng TMCP Quốc Dân" },
  { value: "ShinhanBank", label: "ShinhanBank - Ngân hàng TNHH MTV Shinhan Việt Nam" },
  { value: "SCB", label: "SCB - Ngân hàng TMCP Sài Gòn" },
  { value: "PGBank", label: "PGBank - Ngân hàng TMCP Xăng dầu Petrolimex" },
  { value: "Agribank", label: "Agribank - Ngân hàng Nông nghiệp và PTNT Việt Nam" },
  { value: "Techcombank", label: "Techcombank - Ngân hàng TMCP Kỹ thương Việt Nam" },
  { value: "SaigonBank", label: "SaigonBank - Ngân hàng TMCP Sài Gòn Công Thương" },
  { value: "DongABank", label: "DongABank - Ngân hàng TMCP Đông Á" },
  { value: "BacABank", label: "BacABank - Ngân hàng TMCP Bắc Á" },
  {
    value: "StandardChartered",
    label: "StandardChartered - NH TNHH MTV Standard Chartered Bank Việt Nam",
  },
  { value: "Oceanbank", label: "Oceanbank - Ngân hàng TM TNHH MTV Đại Dương" },
  { value: "VRB", label: "VRB - Ngân hàng Liên doanh Việt - Nga" },
  { value: "ABBANK", label: "ABBANK - Ngân hàng TMCP An Bình" },
  { value: "VietABank", label: "VietABank - Ngân hàng TMCP Việt Á" },
  { value: "Eximbank", label: "Eximbank - Ngân hàng TMCP Xuất Nhập khẩu Việt Nam" },
  { value: "VietBank", label: "VietBank - Ngân hàng TMCP Việt Nam Thương Tín" },
  { value: "IndovinaBank", label: "IndovinaBank - Ngân hàng TNHH Indovina" },
  { value: "BaoVietBank", label: "BaoVietBank - Ngân hàng TMCP Bảo Việt" },
  { value: "PublicBank", label: "PublicBank - Ngân hàng TNHH MTV Public Việt Nam" },
  { value: "SHB", label: "SHB - Ngân hàng TMCP Sài Gòn - Hà Nội" },
  { value: "CBBank", label: "CBBank - Ngân hàng TM TNHH MTV Xây dựng Việt Nam" },
  { value: "OCB", label: "OCB - Ngân hàng TMCP Phương Đông" },
  { value: "KienLongBank", label: "KienLongBank - Ngân hàng TMCP Kiên Long" },
  { value: "CIMB", label: "CIMB - Ngân hàng TNHH MTV CIMB Việt Nam" },
  { value: "HSBC", label: "HSBC - Ngân hàng TNHH MTV HSBC (Việt Nam)" },
  { value: "DBSBank", label: "DBSBank - DBS Bank Ltd - Chi nhánh TP.HCM" },
  { value: "Nonghyup", label: "Nonghyup - Ngân hàng Nonghyup - Chi nhánh Hà Nội" },
  { value: "HongLeong", label: "HongLeong - Ngân hàng TNHH MTV Hong Leong Việt Nam" },
  { value: "Woori", label: "Woori - Ngân hàng TNHH MTV Woori Việt Nam" },
  {
    value: "UnitedOverseas",
    label: "UnitedOverseas - Ngân hàng United Overseas - Chi nhánh TP.HCM",
  },
  { value: "KookminHN", label: "KookminHN - Ngân hàng Kookmin - Chi nhánh Hà Nội" },
  { value: "KookminHCM", label: "KookminHCM - Ngân hàng Kookmin - Chi nhánh TP.HCM" },
  { value: "COOPBANK", label: "COOPBANK - Ngân hàng Hợp tác xã Việt Nam" },
];

/* ===== Alias để search ngân hàng ===== */
const BANK_ALIASES = {
  Vietcombank: ["VCB", "ngoai thuong"],
  VietinBank: ["CTG", "cong thuong"],
  BIDV: ["BIDV", "dau tu phat trien"],
  Agribank: ["AGR", "nong nghiep"],
  Techcombank: ["TCB", "ky thuong"],
  MBBank: ["MBB", "MB", "quan doi"],
  ACB: ["ACB", "a chau"],
  VPBank: ["VPB", "viet nam thinh vuong", "vp bank"],
  Sacombank: ["STB", "sai gon thuong tin", "sacom"],
  TPBank: ["TPB", "tien phong"],
  VIB: ["VIB", "quoc te"],
  HDBank: ["HDB", "phat trien tphcm", "hd bank"],
  SHB: ["SHB", "sai gon ha noi"],
  Eximbank: ["EIB", "xuat nhap khau"],
  OCB: ["OCB", "phuong dong"],
  MSB: ["MSB", "hang hai"],
  SeABank: ["SSB", "dong nam a"],
  LienVietPostBank: ["LPB", "buu dien lien viet", "lienviet"],
  SCB: ["SCB", "sai gon"],
  PGBank: ["PGB", "xang dau petrolimex"],
  VietBank: ["viet bank", "vb"],
  BacABank: ["bac a", "bab"],
  GPBank: ["dau khi toan cau"],
  PVcomBank: ["pvcom", "dai chung"],
  VietCapitalBank: ["ban viet", "vccb", "viet capital"],
  SaigonBank: ["sai gon cong thuong"],
  DongABank: ["dong a"],
  BaoVietBank: ["baoviet"],
  PublicBank: ["public viet nam"],
  NCB: ["quoc dan"],
  ShinhanBank: ["shinhan"],
  StandardChartered: ["standard chartered", "sc"],
  Oceanbank: ["ocean"],
  VRB: ["viet nga", "vrb"],
  IndovinaBank: ["indovina", "ivb"],
  CBBank: ["xay dung"],
  KienLongBank: ["kien long", "klb"],
  CIMB: ["cimb"],
  HSBC: ["hsbc"],
  DBSBank: ["dbs"],
  Woori: ["woori"],
  HongLeong: ["hong leong"],
  UnitedOverseas: ["uob", "united overseas"],
  KookminHN: ["kookmin ha noi", "kb hn"],
  KookminHCM: ["kookmin hcm", "kb hcm"],
  COOPBANK: ["coopbank", "ngan hang hop tac"],
};

// helpers
export const formatMoney = (s = "") => (s || "").replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
export const onlyDigits = (s = "") => (s || "").replace(/\D/g, "");
const normalizeVi = (s = "") =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export const normalizeLocationText = (s = "") =>
  String(s || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

export const toEntityId = (value) => String(value?._id || value?.id || value || "").trim();

export const autoGenerateTournamentCodeFromName = (name = "") => {
  if (!name) return "";
  // Lấy phần trước dấu '-'
  const base = String(name).split("-")[0] || "";
  const tokens = base
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (!tokens.length) return "";

  const code = tokens
    .map((token) => {
      // Lấy ký tự chữ / số đầu tiên
      const m = token.match(/[A-Za-z0-9]/u);
      return m ? m[0].toUpperCase() : "";
    })
    .join("");

  return code.length >= 3 ? code : "";
};

export const BANKS_INDEX = SEPAY_BANKS.map((b) => {
  const aliases = BANK_ALIASES[b.value] || [];
  const hay = normalizeVi([b.value, b.label, ...aliases].join(" "));
  return { ...b, _hay: hay, _aliases: aliases.map(normalizeVi) };
});

export const filterBankOptions = (options, { inputValue }) => {
  const q = normalizeVi(inputValue);
  if (!q) return options.slice(0, 50);
  const parts = q.split(/\s+/).filter(Boolean);

  return options
    .map((opt) => {
      const hay = opt._hay;
      let score = 0;
      const val = normalizeVi(opt.value);
      if (val === q) score += 120;
      if (val.startsWith(q)) score += 90;
      if (opt._aliases.includes(q)) score += 100;
      if (parts.every((p) => hay.includes(p))) score += 70;
      if (hay.startsWith(q)) score += 60;
      if (hay.includes(q)) score += 40;
      return { opt, score };
    })
    .filter((r) => r.score > 0 || q.length <= 1)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.opt)
    .slice(0, 30);
};

export const MAX_IMG_SIZE = 10 * 1024 * 1024; // 10MB
export const YMDHMS = "YYYY-MM-DDTHH:mm:ss";
export const DMYHMS = "DD/MM/YYYY HH:mm:ss";
export const isValidYmdHms = (s) => !!s && dayjs(s, YMDHMS, true).isValid();

const fixZToNaive = (s) => {
  if (!s) return "";
  // Nếu đã đúng dạng YYYY-MM-DDTHH:mm:ss thì giữ nguyên
  if (isValidYmdHms(s)) return s;

  // Parse ISO (có .000+07:00, hoặc Z, hoặc offset khác),
  // rồi format lại thành "YYYY-MM-DDTHH:mm:ss" theo local time
  const d = dayjs(s);
  return d.isValid() ? d.format(YMDHMS) : "";
};

const toInt = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.floor(n) : NaN;
};
const computeBirthYearRange = (startDT, minAge, maxAge) => {
  if (!isValidYmdHms(startDT)) return null;
  const year = dayjs(startDT, YMDHMS, true).year();
  if (!Number.isFinite(minAge) || !Number.isFinite(maxAge)) return null;
  return {
    minBirthYear: year - maxAge,
    maxBirthYear: year - minAge,
  };
};

const defaultTeamFaction = (index) => ({
  _id: "",
  name: index === 0 ? "Phe A" : "Phe B",
  captainUser: null,
  order: index,
  isActive: true,
});

export const normalizeTeamFactionsForForm = (factions = []) => {
  const list = Array.isArray(factions)
    ? [...factions].sort((a, b) => Number(a?.order || 0) - Number(b?.order || 0)).slice(0, 2)
    : [];

  return [0, 1].map((index) => {
    const item = list[index] || {};
    return {
      ...defaultTeamFaction(index),
      _id: item?._id || item?.id || "",
      name: item?.name || defaultTeamFaction(index).name,
      captainUser: item?.captainUser || null,
      order: index,
      isActive: item?.isActive !== false,
    };
  });
};

export const userOptionId = (user) => String(user?._id || user?.id || "").trim();

export const mergeUserOptions = (...groups) => {
  const map = new Map();
  groups
    .flat()
    .filter(Boolean)
    .forEach((user) => {
      const key = userOptionId(user);
      if (key) map.set(key, user);
    });
  return Array.from(map.values());
};

export const captainOptionLabel = (user) => {
  if (!user) return "";
  const nickname = String(user?.nickname || user?.nickName || "").trim();
  const name = String(user?.name || user?.fullName || "").trim();
  const phone = String(user?.phone || "").trim();
  const main = nickname || name || phone || "Người dùng";
  const tail = [name && name !== main ? name : "", phone].filter(Boolean).join(" • ");
  return tail ? `${main} • ${tail}` : main;
};

// Mã nhóm giải (link gọn): các nội dung nhập CÙNG một mã được gom thành một nhóm →
// pickletour.vn/tournament/<mã> (trang tổng quan), /<mã>/videos, /<mã>/album.
export const SLUG_OK = /^[a-z0-9-]{2,40}$/;
export const toSlug = (v) =>
  String(v || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "")
    .slice(0, 40);

export const emptyForm = (nowStr) => ({
  name: "",
  code: "",
  image: "",
  sportType: 1,
  groupId: 0,
  eventType: "double",
  abPairDraw: false,
  tiebreakByDraw: false,
  tournamentMode: "standard",
  teamFactions: normalizeTeamFactionsForForm(),
  nameDisplayMode: "nickname",
  regOpenDT: nowStr,
  registrationDeadlineDT: nowStr,
  startDT: nowStr,
  endDT: nowStr,
  scoreCap: 0,
  scoreGap: 0,
  singleCap: 0,
  location: "",
  contactHtml: "",
  contentHtml: "",
  zaloGroupUrl: "",
  photoAlbums: [], // [{ title, url }] — thư mục Google Drive công khai
  eventSlug: "", // mã nhóm giải (link gọn) — các nội dung cùng mã gom thành một nhóm
  maxPairs: 0,
  noRankDelta: false,
  allowExceedMaxRating: false,
  isTest: false,
  kind: "tournament", // "tournament" | "minigame"

  // phạm vi chấm
  scoringScopeType: "national",
  scoringProvinces: [],

  // ngân hàng
  bankShortName: "",
  bankAccountNumber: "",
  bankAccountName: "",
  registrationFee: "",
  isFreeRegistration: false,
  requireVerifiedPhoneToRegister: false,

  // điều kiện
  requireKyc: true,
  ageRestricted: false,
  ageMin: 0,
  ageMax: 100,
  allowedCourtClusterIds: [],
});

export const formFromTournament = (tour, nowStr) => {
  let scopeType = "national";
  let scopeProvinces = [];
  if (tour.scoringScope?.type === "provinces" && Array.isArray(tour.scoringScope?.provinces)) {
    scopeType = "provinces";
    scopeProvinces = tour.scoringScope.provinces.filter(Boolean);
  } else if (tour.scoringScope?.type === "province" && tour.scoringScope?.province) {
    scopeType = "provinces";
    scopeProvinces = [tour.scoringScope.province];
  }

  const requireKyc =
    typeof tour.requireKyc === "boolean"
      ? tour.requireKyc
      : typeof tour.kycRequired === "boolean"
      ? tour.kycRequired
      : true;

  const ageEnabled = !!(tour.ageRestriction?.enabled ?? tour.ageRestricted ?? false);
  const ageMin = Number(tour.ageRestriction?.minAge ?? tour.ageMin ?? (ageEnabled ? 0 : 0));
  const ageMax = Number(tour.ageRestriction?.maxAge ?? tour.ageMax ?? (ageEnabled ? 100 : 100));

  return {
    name: tour.name || "",
    code: tour.code || "", // NEW
    image: tour.image || "",
    sportType: 1,
    groupId: Number(tour.groupId ?? 0),
    eventType: tour.eventType || "double",
    abPairDraw: !!tour.abPairDraw,
    tiebreakByDraw: !!tour.tiebreakByDraw,
    tournamentMode: (() => {
      const m = String(tour.tournamentMode || "").toLowerCase();
      if (m === "team") return "team";
      if (m === "mlp") return "mlp";
      return "standard";
    })(),
    teamFactions: normalizeTeamFactionsForForm(tour.teamConfig?.factions),
    nameDisplayMode: tour.nameDisplayMode === "fullName" ? "fullName" : "nickname",

    regOpenDT: fixZToNaive(tour.regOpenDate) || nowStr,
    registrationDeadlineDT: fixZToNaive(tour.registrationDeadline) || nowStr,
    startDT: fixZToNaive(tour.startDate) || nowStr,
    endDT: fixZToNaive(tour.endDate) || nowStr,

    scoreCap: Number(tour.scoreCap ?? 0),
    scoreGap: Number(tour.scoreGap ?? 0),
    singleCap: Number(tour.singleCap ?? 0),
    maxPairs: Number(tour.maxPairs ?? 0),
    location: tour.location || "",
    contactHtml: tour.contactHtml || "",
    contentHtml: tour.contentHtml || "",
    zaloGroupUrl: tour.zaloGroupUrl || "",
    photoAlbums: Array.isArray(tour.photoAlbums)
      ? tour.photoAlbums.map((a) => ({ title: a?.title || "", url: a?.url || "" }))
      : [],
    eventSlug: tour.eventSlug || "",
    noRankDelta: !!tour.noRankDelta,
    allowExceedMaxRating: !!tour.allowExceedMaxRating,
    isTest: !!tour.isTest,
    kind: tour.kind === "minigame" ? "minigame" : "tournament",

    scoringScopeType: scopeType,
    scoringProvinces: scopeProvinces,

    bankShortName: tour.bankShortName || tour.bankName || tour.paymentBank || "",
    bankAccountNumber: tour.bankAccountNumber || tour.accountNumber || tour.paymentAccount || "",
    registrationFee:
      tour.registrationFee != null && tour.registrationFee !== ""
        ? String(Number(tour.registrationFee))
        : "",
    isFreeRegistration: tour.isFreeRegistration === true,
    requireVerifiedPhoneToRegister: tour.requireVerifiedPhoneToRegister === true,
    bankAccountName:
      tour.bankAccountName ||
      tour.accountName ||
      tour.paymentAccountName ||
      tour.beneficiaryName ||
      "",

    requireKyc,
    ageRestricted: ageEnabled,
    ageMin: Number.isFinite(ageMin) ? ageMin : 0,
    ageMax: Number.isFinite(ageMax) ? ageMax : 100,
    allowedCourtClusterIds: Array.isArray(tour.allowedCourtClusters)
      ? tour.allowedCourtClusters.map((cluster) => toEntityId(cluster)).filter(Boolean)
      : Array.isArray(tour.allowedCourtClusterIds)
      ? tour.allowedCourtClusterIds.map((cluster) => toEntityId(cluster)).filter(Boolean)
      : [],
  };
};

export const ageRangeOf = (form) => {
  let a = toInt(form.ageMin);
  let b = toInt(form.ageMax);
  if (!Number.isFinite(a)) a = 0;
  if (!Number.isFinite(b)) b = 100;
  a = Math.max(0, Math.min(100, a));
  b = Math.max(0, Math.min(100, b));
  if (a > b) [a, b] = [b, a];
  return [a, b];
};

export const buildPayload = (form) => {
  const {
    scoringScopeType,
    scoringProvinces,
    regOpenDT,
    registrationDeadlineDT,
    startDT,
    endDT,
    ageRestricted,
  } = form;

  const [mn, mx] = ageRangeOf(form);
  const yob = computeBirthYearRange(startDT, mn, mx);
  const code = (form.code || "").trim().toUpperCase();

  const payload = {
    name: (form.name || "").trim(),
    image: form.image || "",
    sportType: 1,
    groupId: Number(form.groupId) || 0,
    eventType: form.eventType,
    abPairDraw: form.eventType === "double" ? !!form.abPairDraw : false,
    tiebreakByDraw: !!form.tiebreakByDraw,
    tournamentMode: ["team", "mlp"].includes(form.tournamentMode)
      ? form.tournamentMode
      : "standard",
    nameDisplayMode: form.nameDisplayMode === "fullName" ? "fullName" : "nickname",

    regOpenDate: regOpenDT,
    registrationDeadline: registrationDeadlineDT,
    startDate: startDT,
    endDate: endDT,

    scoreCap: Number(form.scoreCap) || 0,
    scoreGap: Number(form.scoreGap) || 0,
    singleCap: Number(form.singleCap) || 0,
    location: form.location,
    contactHtml: form.contactHtml,
    contentHtml: form.contentHtml,
    zaloGroupUrl: form.zaloGroupUrl,
    photoAlbums: (form.photoAlbums || [])
      .map((a) => ({ title: String(a?.title || "").trim(), url: String(a?.url || "").trim() }))
      .filter((a) => a.url),
    eventSlug: String(form.eventSlug || "").trim().toLowerCase(),
    maxPairs: Number(form.maxPairs) || 0,
    noRankDelta: !!form.noRankDelta,
    allowExceedMaxRating: !!form.allowExceedMaxRating,
    isTest: !!form.isTest,
    kind: form.kind === "minigame" ? "minigame" : "tournament",

    scoringScope: {
      type: scoringScopeType,
      provinces: scoringScopeType === "provinces" ? scoringProvinces : [],
    },

    bankShortName: form.bankShortName || "",
    bankAccountNumber: (form.bankAccountNumber || "").trim(),
    bankAccountName: (form.bankAccountName || "").trim(),
    registrationFee: Number(form.registrationFee) || 0,
    isFreeRegistration: !!form.isFreeRegistration,
    requireVerifiedPhoneToRegister: !!form.requireVerifiedPhoneToRegister,
    allowedCourtClusterIds: Array.isArray(form.allowedCourtClusterIds)
      ? form.allowedCourtClusterIds
          .map((value) => toEntityId(value))
          .filter(Boolean)
      : [],

    requireKyc: !!form.requireKyc,
    ageRestriction: {
      enabled: !!ageRestricted,
      minAge: mn,
      maxAge: mx,
      ...(yob ? { minBirthYear: yob.minBirthYear, maxBirthYear: yob.maxBirthYear } : {}),
    },

    // backward keys (nếu BE cũ còn đọc)
    ageRestricted: !!ageRestricted,
    ageMin: mn,
    ageMax: mx,
  };

  // Chỉ gửi lên nếu có mã (để trống thì BE tự generate)
  if (payload.tournamentMode === "team") {
    payload.teamConfig = {
      factions: normalizeTeamFactionsForForm(form.teamFactions).map((item, index) => ({
        ...(item?._id ? { _id: item._id } : {}),
        name: String(item?.name || "")
          .replace(/\s+/g, " ")
          .trim(),
        captainUser: userOptionId(item?.captainUser) || null,
        order: index,
        isActive: item?.isActive !== false,
      })),
    };
  }

  if (code) {
    payload.code = code;
  }

  if (payload.isFreeRegistration) {
    payload.bankShortName = "";
    payload.bankAccountNumber = "";
    payload.bankAccountName = "";
    payload.registrationFee = 0;
  }

  return payload;
};

// Các mục của biểu mẫu và trường gửi đi thuộc từng mục (để biết mục nào đang có thay đổi chưa lưu)
export const FORM_SECTIONS = [
  {
    key: "chinh",
    label: "Thông tin chính",
    icon: "info",
    fields: ["kind", "name", "code", "image", "location"],
  },
  {
    key: "thethuc",
    label: "Thể thức",
    icon: "account_tree",
    fields: ["eventType", "tournamentMode", "teamConfig", "abPairDraw", "allowedCourtClusterIds"],
  },
  {
    key: "thoigian",
    label: "Thời gian",
    icon: "event",
    fields: ["regOpenDate", "registrationDeadline", "startDate", "endDate"],
  },
  {
    key: "dangky",
    label: "Đăng ký và lệ phí",
    icon: "payments",
    fields: [
      "maxPairs",
      "requireVerifiedPhoneToRegister",
      "isFreeRegistration",
      "bankShortName",
      "bankAccountNumber",
      "bankAccountName",
      "registrationFee",
    ],
  },
  {
    key: "dieukien",
    label: "Điều kiện tham gia",
    icon: "verified_user",
    fields: [
      "requireKyc",
      "ageRestriction",
      "singleCap",
      "scoreCap",
      "scoreGap",
      "allowExceedMaxRating",
      "scoringScope",
    ],
  },
  {
    key: "noidung",
    label: "Nội dung và liên hệ",
    icon: "article",
    fields: ["contentHtml", "contactHtml", "zaloGroupUrl", "photoAlbums"],
  },
  {
    key: "tinhdiem",
    label: "Cách tính điểm",
    icon: "leaderboard",
    fields: ["noRankDelta", "tiebreakByDraw"],
  },
  {
    key: "nangcao",
    label: "Nâng cao",
    icon: "tune",
    fields: ["nameDisplayMode", "eventSlug", "isTest", "groupId"],
  },
];

// Mục nào khác với bản đã lưu. `base` là chuỗi JSON của gói dữ liệu lúc tải xong.
export const changedSections = (base, payload) => {
  if (!base) return [];
  const old = JSON.parse(base);
  const now = JSON.parse(JSON.stringify(payload));
  const same = (k) => {
    // Đổi ngày thi đấu làm khoảng năm sinh đổi theo: không coi đó là sửa điều kiện tuổi
    const pick = (v) => (k === "ageRestriction" ? [v?.enabled, v?.minAge, v?.maxAge] : v);
    return JSON.stringify(pick(old[k])) === JSON.stringify(pick(now[k]));
  };
  return FORM_SECTIONS.filter((s) => !s.fields.every(same)).map((s) => s.key);
};

// Kiểm tra trước khi gửi. Trả về { field, section, message } của lỗi đầu tiên, hoặc null.
// Tên, địa điểm (và ảnh khi tạo mới) là những thứ máy chủ luôn từ chối nếu thiếu.
export const validateForm = (form, { isNew } = {}) => {
  const bad = (section, field, message) => ({ section, field, message });
  const name = (form.name || "").trim();
  if (name.length < 2) return bad("chinh", "name", "Nhập tên giải, ít nhất 2 ký tự.");
  if (name.length > 120) return bad("chinh", "name", "Tên giải dài quá 120 ký tự, hãy rút gọn.");
  if (String(form.location || "").trim().length < 2) {
    return bad("chinh", "location", "Nhập địa điểm thi đấu.");
  }
  if (isNew && !String(form.image || "").trim()) {
    return bad("chinh", "image", "Chọn ảnh đại diện cho giải.");
  }
  const times = [
    ["regOpenDT", "Mở đăng ký"],
    ["registrationDeadlineDT", "Hạn chót đăng ký"],
    ["startDT", "Bắt đầu thi đấu"],
    ["endDT", "Kết thúc giải"],
  ];
  const wrongTime = times.find(([key]) => !isValidYmdHms(form[key]));
  if (wrongTime) {
    return bad("thoigian", wrongTime[0], `"${wrongTime[1]}" chưa đúng. Nhập đủ ngày và giờ.`);
  }
  if (!form.isFreeRegistration) {
    if (!SEPAY_BANKS.some((b) => b.value === form.bankShortName)) {
      return bad("dangky", "bankShortName", "Chọn ngân hàng nhận lệ phí, hoặc tắt thu lệ phí.");
    }
    if (
      !/^\d*$/.test(form.bankAccountNumber) ||
      (form.bankAccountNumber && form.bankAccountNumber.length < 4)
    ) {
      return bad("dangky", "bankAccountNumber", "Số tài khoản chỉ gồm chữ số và có ít nhất 4 số.");
    }
    if ((form.bankShortName || form.bankAccountNumber) && !form.bankAccountName.trim()) {
      return bad("dangky", "bankAccountName", "Nhập tên chủ tài khoản.");
    }
    if (
      form.registrationFee !== "" &&
      (Number.isNaN(Number(form.registrationFee)) || Number(form.registrationFee) < 0)
    ) {
      return bad("dangky", "registrationFee", "Lệ phí không hợp lệ, không được âm.");
    }
  }
  if (form.scoringScopeType === "provinces") {
    const list = (form.scoringProvinces || []).filter(Boolean);
    if (!list.length) return bad("dieukien", "scoringProvinces", "Chọn ít nhất một tỉnh, thành.");
    const invalid = list.find((p) => !VN_PROVINCES.includes(p));
    if (invalid) {
      return bad("dieukien", "scoringProvinces", `Tỉnh, thành không có trong danh sách: ${invalid}`);
    }
  }
  const rawCode = (form.code || "").trim();
  if (rawCode && rawCode.length < 3) {
    return bad("chinh", "code", "Mã giải cần ít nhất 3 ký tự.");
  }
  if (form.tournamentMode === "team") {
    const factions = normalizeTeamFactionsForForm(form.teamFactions);
    if (factions.some((item) => !String(item?.name || "").trim())) {
      return bad("thethuc", "teamFactions", "Giải đồng đội cần đủ tên hai phe.");
    }
    if (factions.some((item) => !userOptionId(item?.captainUser))) {
      return bad("thethuc", "teamFactions", "Giải đồng đội cần chọn đội trưởng cho từng phe.");
    }
  }
  return null;
};

// Điều đáng ngờ về thời gian: chỉ nhắc, không chặn lưu
export const timeWarnings = (form) => {
  const at = (k) => (isValidYmdHms(form[k]) ? dayjs(form[k], YMDHMS, true) : null);
  const [open, close, start, end] = ["regOpenDT", "registrationDeadlineDT", "startDT", "endDT"].map(at);
  return [
    open && close && !close.isAfter(open)
      ? "Hạn chót đăng ký phải sau lúc mở, nếu không sẽ không ai đăng ký được."
      : null,
    close && start && close.isAfter(start) ? "Hạn chót đăng ký đang muộn hơn lúc bắt đầu thi đấu." : null,
    start && end && !end.isAfter(start) ? "Giờ kết thúc giải phải sau giờ bắt đầu." : null,
  ].filter(Boolean);
};
