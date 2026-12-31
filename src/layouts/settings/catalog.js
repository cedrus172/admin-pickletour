// Danh mục cài đặt: mỗi mục có tên, câu nói hệ quả và từ khoá để tìm. Thêm cài đặt mới thì khai ở đây.
//   path: đường dẫn trong dữ liệu gửi lên · kind: switch | text | number | select | choice
//   more: phần ít dùng, gập lại · block: khối riêng vẽ ở trang chính (Zalo, xem trực tiếp…)
import {
  AI_COMMENTARY_LANGUAGE_OPTIONS,
  AI_COMMENTARY_TONE_OPTIONS,
  AI_COMMENTARY_VOICE_OPTIONS,
} from "./settingsData";

const UNUSED = "Máy chủ chưa đọc mục này, đổi cũng chưa có tác dụng.";
const sw = (path, label, hint, words = "", extra = {}) => ({
  kind: "switch",
  path,
  label,
  hint,
  words,
  ...extra,
});
const num = (path, label, limits, hint = "", words = "") => ({
  kind: "number",
  path,
  label,
  hint,
  words,
  ...limits,
});
const text = (path, label, hint = "", extra = {}) => ({ kind: "text", path, label, hint, ...extra });
const log = (key, label, limits, hint, words) =>
  num(`observerLogging.${key}`, label, limits, hint, words);

export const TOPICS = [
  {
    part: "Người dùng nhìn thấy",
    id: "giao-dien",
    icon: "web",
    title: "Giao diện website",
    groups: [
      {
        title: "Phiên bản giao diện",
        desc: "Người vào website thấy bản được chọn sau khi bạn lưu. Các bản khác vẫn còn, đổi lại lúc nào cũng được.",
        fields: [
          {
            kind: "choice",
            path: "frontendUi.version",
            label: "Phiên bản giao diện website",
            words: "frontend ui theme",
            options: [
              { value: "v1", label: "V1, bản đầu tiên", hint: "Giao diện cũ nhất của website." },
              { value: "v2", label: "V2", hint: "Bố cục mới hơn V1, cùng đường dẫn và dữ liệu." },
              { value: "v3", label: "V3, thể thao", hint: "Xanh navy và xanh cyan theo app điện thoại." },
              {
                value: "v4",
                label: "V4, sáng",
                hint: "Xanh dương và xanh chanh theo app mới. Xem thử trước tại pickletour.vn/?ui=v4",
              },
            ],
          },
        ],
      },
      {
        title: "Trợ lý Pikora",
        fields: [
          sw("pikora.enabled", "Hiện trợ lý Pikora", "Tắt thì nút trợ lý biến mất khỏi website.", "chatbot ai"),
        ],
      },
      {
        title: "Trang hướng dẫn",
        fields: [
          text("links.guideUrl", "Địa chỉ trang hướng dẫn", "Nút hướng dẫn trên web và app mở trang này.", {
            placeholder: "https://docs.pickletour.vn/huong-dan",
            words: "url link faq docs",
          }),
          text(
            "links.docsApiBaseUrl",
            "Địa chỉ máy chủ dùng trong tài liệu API",
            "Ví dụ và khung gọi thử trong tài liệu API gọi tới địa chỉ này. Để trống thì tự chọn theo nơi đang chạy.",
            { placeholder: "https://pickletour.vn", words: "url base docs" }
          ),
        ],
      },
    ],
  },
  {
    part: "Người dùng nhìn thấy",
    id: "tinh-nang",
    icon: "toggle_on",
    title: "Bật tắt tính năng",
    desc: "Tắt thì tính năng ẩn khỏi web và app với người dùng, quản trị viên vẫn dùng thử được.",
    groups: [
      {
        title: "Video và ảnh",
        desc: "Bấm là lưu ngay.",
        fields: [
          sw("features.highlightVar", "Highlight và VAR", "Tắt thì ẩn phần AI tự dựng highlight và soi VAR từ video trận, gồm cả nút ở Cắt Cam Sân."),
          sw("features.highlightCut", "Cắt highlight từ video trận", "Tắt thì mất nút cắt trên trình phát video YouTube, người xem không tự xuất clip được."),
          sw("features.photoAlbum", "Album ảnh giải", "Tắt thì nút Album ảnh biến mất ở trang giải, danh sách giải và trang đăng ký."),
          sw("features.albumFaceSearch", "Tìm ảnh theo khuôn mặt", "Tắt thì trong album không còn “Tìm ảnh của tôi” và “Tìm ảnh người này”."),
          sw("features.albumIdentify", "Nhận diện người trong ảnh", "Tắt thì mất nút “Đây là ai?” dùng để nhận ra tài khoản vận động viên từ khuôn mặt."),
          sw("features.heroBanner", "Ảnh nền AI ở đầu trang giải", "Tắt thì trang giải quay về đầu trang kiểu cũ, không dùng ảnh nền tạo từ poster.", "banner"),
        ],
      },
      {
        title: "Giải đấu và đăng ký",
        desc: "Bấm là lưu ngay.",
        fields: [
          sw("features.minigame", "Minigame", "Tắt thì ẩn các minigame ở trang chủ, danh sách giải và mục Giải nổi bật."),
          sw(
            "features.selfTournament",
            "Chủ giải tự tạo giải với AI",
            "Bật thì người đã xác minh danh tính tự tạo giải trên app và bạn duyệt ở mục Giải tự tạo. Tắt thì chỉ quản trị thấy."
          ),
          sw("features.guestRegistration", "Đăng ký hộ người chưa có tài khoản", "Tắt thì quản trị không đăng ký được vận động viên ngoài hệ thống bằng số điện thoại.", "khách guest"),
          sw("features.spcFaceLookup", "Tra cứu vận động viên từ ảnh", "Tắt thì quản trị không tìm được tên và số điện thoại từ khuôn mặt trong dữ liệu SPC."),
          sw("features.facebookLogin", "Đăng nhập bằng Facebook", "Tắt thì mất nút Facebook ở trang đăng nhập và mục liên kết Facebook trong hồ sơ."),
        ],
      },
      {
        title: "Công cụ trong trang Quản lý giải",
        fields: [
          sw("liveCourtMonitor.enabled", "Quản lý phát trực tiếp theo sân", "Tắt thì nút “Quản lý live sân” ẩn ở mọi trang Quản lý giải. Nên tắt khi không còn dùng app live điện thoại.", "live court"),
        ],
      },
    ],
  },
  {
    part: "Người dùng nhìn thấy",
    id: "app",
    icon: "smartphone",
    title: "Ứng dụng điện thoại",
    groups: [
      {
        title: "Cập nhật app từ xa",
        fields: [
          sw("ota.enabled", "Cho app tự tìm bản cập nhật", "Tắt thì app không kiểm tra và không báo có bản cập nhật từ xa cho tới khi bật lại.", "ota hot update bundle"),
          sw("ota.forceUpdateEnabled", "Bắt buộc cập nhật", "Bật thì người dùng phải cập nhật mới dùng tiếp được. Tắt thì họ có thể chọn để sau.", "ota force"),
        ],
      },
      {
        title: "Nội dung app mở ra",
        desc: "App đổi theo ở lần mở tiếp theo hoặc khi người dùng quay lại app.",
        fields: [
          {
            kind: "choice",
            path: "appShell.mode",
            label: "App hiển thị gì khi mở",
            words: "webview native nhúng",
            options: [
              { value: "native", label: "Giao diện của app", hint: "Cách dùng bình thường." },
              {
                value: "webview",
                label: "Nhúng một trang web",
                hint: "Cả app chỉ hiện trang web ở địa chỉ bên dưới.",
              },
            ],
          },
          text(
            "appShell.webViewUrl",
            "Địa chỉ trang web nhúng",
            (form) =>
              form.appShell?.mode === "webview" && !form.appShell?.webViewUrl?.trim()
                ? "Chưa có địa chỉ nên app vẫn dùng giao diện bình thường."
                : "Chỉ dùng khi chọn nhúng trang web. Để trống hoặc sai địa chỉ thì app dùng giao diện bình thường.",
            { placeholder: "https://pickletour.vn", words: "url webview" }
          ),
        ],
      },
    ],
  },
  {
    part: "Người dùng nhìn thấy",
    id: "bao-tri",
    icon: "construction",
    title: "Bảo trì",
    groups: [
      {
        title: "Đóng hệ thống để bảo trì",
        fields: [
          sw(
            "maintenance.enabled",
            "Chế độ bảo trì",
            "Bật là có hiệu lực ngay: người dùng web và app chỉ thấy thông báo bảo trì. Trang quản trị vẫn vào được.",
            "maintenance đóng cửa",
            {
              ask: {
                title: "Đóng hệ thống ngay bây giờ?",
                text: "Mọi người dùng web và app sẽ không vào được, chỉ thấy thông báo bảo trì. Bạn tắt lại ở chính công tắc này.",
                confirm: "Đóng để bảo trì",
                danger: true,
              },
            }
          ),
          text("maintenance.message", "Thông báo cho người dùng", "Đổi câu này thì bấm Lưu thay đổi. Để trống thì hiện câu mặc định.", {
            placeholder: "Ví dụ: Hệ thống bảo trì từ 23:00 đến 01:00.",
          }),
        ],
      },
    ],
  },
  {
    part: "Tài khoản",
    id: "dang-ky",
    icon: "person_add",
    title: "Đăng ký và hồ sơ",
    groups: [
      {
        title: "Đăng ký tài khoản",
        fields: [
          sw("registration.open", "Cho đăng ký tài khoản mới", "Tắt thì không ai tạo được tài khoản mới, người đã có tài khoản vẫn đăng nhập bình thường.", "register"),
          sw("registration.requireOptionalProfileFields", "Bắt buộc điền đủ hồ sơ", "Bật thì khi đăng ký phải có số điện thoại, giới tính, tỉnh thành và ngày sinh."),
          sw("captcha.enabled", "Chặn robot khi đăng nhập và đăng ký", "Tắt thì bỏ bước xác nhận không phải robot. Chỉ chạy khi máy chủ đã cài khoá CAPTCHA.", "captcha cap"),
        ],
      },
      {
        title: "Biệt danh",
        fields: [
          num("profile.nicknameChangeCooldownDays", "Số ngày giữa hai lần đổi biệt danh", { min: 0, max: 365, unit: "ngày" }, "0 là đổi thoải mái. Áp dụng cho mọi tài khoản. Quản trị sửa hộ ở trang Người dùng thì không bị chặn.", "nickname cooldown"),
        ],
      },
      {
        title: "Ảnh đại diện",
        fields: [
          sw("uploads.avatarAiModeration", "Kiểm duyệt ảnh đại diện bằng AI", "Bật thì ảnh không rõ mặt, quá đông người, ảnh trẻ em cho tài khoản người lớn hoặc nội dung xấu bị từ chối. AI không chắc thì vẫn cho qua.", "claude avatar"),
          sw("uploads.avatarLogoEnabled", "Chèn logo vào ảnh đại diện", "Bật thì ảnh tải lên từ nay có logo, nếu máy chủ đã cài logo.", "avatar"),
          num("uploads.avatarMaxPeople", "Số người tối đa trong một ảnh", { min: 1, max: 20, unit: "người" }, "Ảnh đông hơn mức này bị từ chối.", "avatar"),
        ],
        more: [num("uploads.maxAvatarSizeMB", "Dung lượng ảnh tối đa", { min: 1, max: 50, unit: "MB" }, UNUSED, "avatar upload")],
        moreTitle: "Mục chưa có tác dụng",
      },
    ],
  },
  {
    part: "Tài khoản",
    id: "kyc",
    icon: "badge",
    title: "Xác minh danh tính",
    groups: [
      {
        title: "Duyệt hồ sơ căn cước",
        desc: "Hồ sơ không được duyệt tự động thì nằm ở danh sách chờ để bạn duyệt tay.",
        fields: [
          sw("kyc.enabled", "Cho hệ thống tự duyệt", "Tắt thì hai cách tự duyệt bên dưới đều dừng, mọi hồ sơ chờ duyệt tay.", "kyc cccd"),
          sw("kyc.autoApprove", "Duyệt khi thông tin trên ảnh khớp hồ sơ", "Bật thì hồ sơ khớp được duyệt ngay, không ai xem lại.", "kyc tự động cccd auto approve"),
          sw("kyc.aiReview", "Duyệt bằng AI (Claude)", "Bật thì AI xem ảnh căn cước rồi tự duyệt hoặc từ chối. AI không chắc hoặc gặp lỗi thì hồ sơ vẫn chờ.", "kyc cccd"),
          sw("kyc.disableOcr", "Bỏ bước đọc chữ trên ảnh", "Bật thì không quét chữ trước, để AI tự đọc ảnh. Nên bật cùng duyệt bằng AI.", "ocr kyc cccd"),
        ],
        more: [
          num("kyc.faceMatchThreshold", "Ngưỡng khớp khuôn mặt", { min: 0, max: 1, step: 0.01 }, UNUSED, "kyc face match threshold"),
        ],
        moreTitle: "Mục chưa có tác dụng",
      },
    ],
  },
  {
    part: "Tài khoản",
    id: "bao-mat",
    icon: "shield",
    title: "Riêng tư và bảo mật",
    groups: [
      {
        title: "Điểm trình",
        fields: [
          sw("privacy.hideUserRatings", "Ẩn điểm trình của người khác", "Bật thì người dùng và trọng tài chỉ thấy điểm của chính mình trên bảng xếp hạng, hồ sơ và lịch sử trận. Quản trị vẫn thấy hết.", "rating"),
          sw("privacy.hideUserRatingsSelf", "Ẩn cả điểm trình của chính họ", "Bật thì người dùng thấy *** thay cho điểm của mình, kể cả khi công tắc trên đang tắt.", "rating"),
        ],
      },
      {
        title: "Chống lạm dụng",
        fields: [
          sw("search.limitEnabled", "Giới hạn lượt tra cứu bảng xếp hạng", "Tắt thì khách và người dùng tìm bao nhiêu lần một ngày cũng được.", "search quota tìm kiếm"),
          sw("checkpoint.enabled", "Kiểm tra bảo mật tài khoản", "Tắt thì hệ thống không yêu cầu xác minh thêm và người đang bị giữ lại được vào ngay.", "checkpoint"),
        ],
      },
      {
        title: "Tài khoản quản trị",
        desc: "Hai mục này đã có chỗ lưu nhưng máy chủ chưa dùng tới.",
        fields: [
          sw("security.enforce2FAForAdmins", "Bắt quản trị xác thực hai lớp", UNUSED, "2fa otp"),
          num("security.sessionTTLHours", "Thời hạn đăng nhập", { min: 1, max: 720, unit: "giờ" }, UNUSED, "session phiên"),
        ],
      },
    ],
  },
  {
    part: "Tài khoản",
    id: "zalo",
    icon: "sms",
    title: "Mã OTP qua Zalo",
    block: "zalo",
    find: [
      ["zaloZns.enabled", "Xác thực số điện thoại khi đăng ký", "otp zns"],
      ["zaloZns.forcePhoneVerification", "Bắt tài khoản cũ xác thực số điện thoại", "otp zns kích hoạt"],
      ["zaloZns.requireVerifiedForActions", "Chỉ người đã xác thực mới đăng Chợ và kèo giao lưu", "otp zns"],
      ["zaloZns.accessToken", "Mã truy cập Zalo", "access token zns"],
      ["zaloZns.templateId", "Mã mẫu tin Zalo", "template zns"],
      ["zaloZns.appId", "Mã ứng dụng Zalo", "app id zns"],
      ["zaloZns.secretKey", "Khoá bí mật Zalo", "secret key zns"],
      ["zaloZns.refreshToken", "Mã làm mới Zalo", "refresh token zns"],
      ["", "Gửi thử mã OTP", "test zns zalo"],
    ],
  },
  {
    part: "Giải đấu và phát sóng",
    id: "trong-tai",
    icon: "sports",
    title: "Trọng tài",
    groups: [
      {
        title: "App trọng tài",
        desc: "Bấm là lưu ngay, app trọng tài đổi theo mà không cần cập nhật.",
        fields: [
          sw("referee.matchControlLockEnabled", "Mỗi trận chỉ một máy được chấm", "Bật thì trọng tài nhận trận trước giữ quyền chấm. Tắt thì nhiều máy chấm cùng lúc, và các trận đang giữ được thả ra ngay.", "khóa bắt trận lock"),
          sw("referee.optimisticScoringEnabled", "Cộng điểm trên máy trước, gửi sau", "Bật thì bấm là lên điểm ngay kể cả khi mạng yếu. Tắt thì chờ máy chủ trả lời mới đổi điểm.", "optimistic chấm điểm"),
        ],
      },
    ],
  },
  {
    part: "Giải đấu và phát sóng",
    id: "xem-live",
    icon: "live_tv",
    title: "Xem trực tiếp giải đấu",
    block: "eventLive",
    find: [
      ["eventLive.enabled", "Bật trang xem trực tiếp", "event live youtube banner trang chủ"],
      ["eventLive.autoNotify", "Tự gửi thông báo khi giải lên sóng", "push event live"],
      ["eventLive.autoNotifyCooldownMinutes", "Thời gian nghỉ giữa hai lần tự gửi", "cooldown push"],
      ["eventLive.eventName", "Tên giải hiển thị", "event live"],
      ["eventLive.slug", "Đường dẫn riêng", "slug url event live"],
      ["eventLive.pinnedToHome", "Hiện ở trang chủ", "banner ghim"],
      ["eventLive.startAt", "Giờ bắt đầu sự kiện", "đếm ngược"],
      ["eventLive.youtubeChannel", "Kênh YouTube", "channel"],
      ["eventLive.replayTitleFilter", "Lọc video xem lại", "tên sân replay"],
      ["eventLive.youtubeApiKey", "Khoá YouTube", "api key data v3"],
      ["eventLive.eventLogoUrl", "Logo giải", "ảnh url"],
      ["eventLive.bannerImageUrl", "Ảnh nền đầu trang", "banner url"],
      ["eventLive.tournamentId", "Giải liên kết trong hệ thống", "tournament id mã giải"],
      ["eventLive.manualStreams", "Luồng thêm tay", "hls m3u8 facebook manual stream"],
      ["eventLive.events", "Các giải khác chạy song song", "nhiều giải"],
      ["", "Gửi thông báo đang trực tiếp", "push live"],
      ["", "Lượt xem trang trực tiếp", "thống kê stats"],
    ],
  },
  {
    part: "Giải đấu và phát sóng",
    id: "ban-ghi",
    icon: "video_library",
    title: "Bản ghi trận đấu",
    groups: [
      {
        title: "Khi máy quay mất kết nối",
        fields: [
          num(
            "liveRecording.autoExportNoSegmentMinutes",
            "Tự chốt bản ghi sau",
            { min: 1, max: 1440, unit: "phút" },
            "Quá thời gian này không có hình mới thì bản ghi được chốt và đem đi xuất. Máy chủ luôn chờ ít nhất 60 phút, nhập thấp hơn vẫn thành 60.",
            "timeout segment live recording"
          ),
          text(
            "links.liveObserverUrl",
            "Máy chủ theo dõi thiết bị phát",
            "App PickleTour Live gửi tình trạng máy lên địa chỉ này. Để trống là tắt.",
            { placeholder: "http://10.0.0.5:8787/", words: "observer vps url telemetry" }
          ),
        ],
      },
    ],
    block: "drive",
    find: [
      ["recordingDrive.enabled", "Lưu bản ghi lên Google Drive", "google drive export"],
      ["recordingDrive.mode", "Nơi lưu trên Google Drive", "google drive shared oauth service account"],
      ["recordingDrive.showAdvancedControls", "Hiện tuỳ chọn nâng cao của Drive", "google drive advanced"],
      ["recordingDrive.useModernPickerFlow", "Chọn thư mục bằng hộp thoại Google", "google drive picker drive.file"],
      ["recordingDrive.folderId", "Thư mục lưu bản ghi", "google drive folder id"],
      ["recordingDrive.sharedDriveId", "Mã Drive dùng chung", "google drive shared id"],
    ],
  },
  {
    part: "Giải đấu và phát sóng",
    id: "binh-luan",
    icon: "record_voice_over",
    title: "Bình luận và lớp phủ AI",
    groups: [
      {
        title: "Bình luận viên AI",
        desc: "Lồng giọng bình luận vào video trận sau khi video đã lên Google Drive.",
        fields: [
          sw("liveRecording.aiCommentary.enabled", "Bật bình luận viên AI", "Tắt thì không video nào được lồng tiếng nữa, kể cả bấm tay ở trang Bình luận AI.", "blv lồng tiếng commentary"),
          sw("liveRecording.aiCommentary.autoGenerateAfterDriveUpload", "Tự lồng tiếng khi video lên Drive", "Tắt thì bạn phải bấm tay từng trận. Chỉ chạy với trận đã kết thúc.", "blv auto"),
          sw("liveRecording.aiCommentary.keepOriginalAudioBed", "Giữ tiếng sân làm nền", "Bật thì vẫn nghe tiếng sân và cổ động viên, tự nhỏ lại khi bình luận viên nói.", "blv ambience"),
          { kind: "select", path: "liveRecording.aiCommentary.defaultLanguage", label: "Ngôn ngữ", options: AI_COMMENTARY_LANGUAGE_OPTIONS, words: "blv" },
          { kind: "select", path: "liveRecording.aiCommentary.defaultVoicePreset", label: "Giọng đọc", options: AI_COMMENTARY_VOICE_OPTIONS, words: "blv voice" },
          { kind: "select", path: "liveRecording.aiCommentary.defaultTonePreset", label: "Phong cách", options: AI_COMMENTARY_TONE_OPTIONS, words: "blv tông tone" },
          num("liveRecording.aiCommentary.audioBedLevelDb", "Âm lượng tiếng sân", { min: -40, max: 0, unit: "dB" }, "Càng âm càng nhỏ, thường dùng -18.", "blv nền"),
          num("liveRecording.aiCommentary.duckAmountDb", "Giảm thêm khi bình luận viên nói", { min: -30, max: 0, unit: "dB" }, "Thường dùng -12.", "blv duck"),
        ],
      },
    ],
    block: "aiVoice",
    find: [
      ["liveRecording.aiCommentary.scriptBaseUrl", "Địa chỉ dịch vụ viết lời", "script base url blv"],
      ["liveRecording.aiCommentary.scriptModel", "Mô hình viết lời", "script model blv"],
      ["liveRecording.aiCommentary.ttsBaseUrl", "Địa chỉ dịch vụ giọng đọc", "tts base url blv edge"],
      ["liveRecording.aiCommentary.ttsModel", "Mô hình giọng đọc", "tts model blv edge"],
      ["", "Khoá Anthropic để tạo lớp phủ từ poster", "overlay generator api key claude"],
    ],
  },
  {
    part: "Vận hành",
    id: "thong-bao",
    icon: "notifications",
    title: "Thông báo",
    groups: [
      {
        title: "Thông báo đẩy tới điện thoại",
        fields: [
          sw("notifications.systemPushEnabled", "Gửi thông báo đẩy", "Tắt thì không một thông báo nào của hệ thống tới điện thoại người dùng, kể cả thông báo trận đấu.", "push"),
        ],
      },
      {
        title: "Khiếu nại qua Telegram",
        desc: "Hai mục này đã có chỗ lưu nhưng máy chủ chưa dùng tới. Cảnh báo Telegram đang chạy nằm ở mục Giám sát và cảnh báo.",
        fields: [
          sw("notifications.telegramEnabled", "Báo khiếu nại lên Telegram", UNUSED, "telegram"),
          text("notifications.telegramComplaintChatId", "Mã nhóm nhận khiếu nại", UNUSED, {
            placeholder: "-1001234567890",
            words: "telegram chat id complaint",
          }),
        ],
      },
    ],
  },
  {
    part: "Vận hành",
    id: "giam-sat",
    icon: "monitor_heart",
    title: "Giám sát và cảnh báo",
    block: "ops",
    find: [
      ["opsMonitor.enabled", "Cảnh báo sự cố lên Telegram", "ops monitor"],
      ["opsMonitor.digestEnabled", "Báo cáo tổng hợp hằng ngày", "digest ops"],
      ["opsMonitor.botToken", "Mã bot Telegram", "bot token ops"],
      ["opsMonitor.chatId", "Nhóm nhận cảnh báo", "chat id ops"],
      ["opsMonitor.threadId", "Chủ đề trong nhóm", "thread id topic ops"],
      ["opsMonitor.appLabel", "Tên hệ thống trong tin nhắn", "nhãn app label ops"],
      ["", "Kiểm tra ngay các kết nối và chứng chỉ", "quét ssl trạng thái ops"],
    ],
  },
  {
    part: "Vận hành",
    id: "nhat-ky",
    icon: "receipt_long",
    title: "Nhật ký máy chủ",
    desc: "Ghi lại hoạt động của máy chủ để tìm lỗi. Việc ghi chạy nền nên không làm chậm người dùng, khi quá tải hệ thống tự bỏ bớt.",
    groups: [
      {
        title: "Ghi những gì, ở đâu",
        fields: [
          {
            kind: "select",
            path: "observerLogging.smartMode",
            label: "Nơi ghi",
            hint: "Tự chuyển: bình thường ghi ở máy chính, lúc quá tải chuyển sang máy theo dõi.",
            words: "smart mode observer azure",
            options: [
              { value: "smart", label: "Tự chuyển theo tải" },
              { value: "primary", label: "Chỉ máy chính" },
              { value: "observer", label: "Chỉ máy theo dõi" },
              { value: "hybrid", label: "Cả hai nơi" },
            ],
          },
          {
            kind: "select",
            path: "observerLogging.minLevel",
            label: "Ghi từ mức nào",
            words: "min level",
            options: [
              { value: "info", label: "Mọi lượt gọi" },
              { value: "warn", label: "Cảnh báo trở lên (mã 4xx, 5xx)" },
              { value: "error", label: "Chỉ lỗi máy chủ (mã 5xx)" },
            ],
          },
          num("observerLogging.primaryRetentionDays", "Giữ nhật ký trong", { min: 1, max: 365, unit: "ngày" }, "Cũ hơn thì tự xoá khỏi máy chính.", "retention"),
          num("observerLogging.successSampleRate", "Tỷ lệ lượt gọi thành công được ghi", { min: 0, max: 1, step: 0.05 }, "1 là ghi hết, 0,2 là ghi 20%. Lượt gọi lỗi luôn được ghi.", "sampling"),
          sw("observerLogging.primaryLogEnabled", "Ghi vào máy chính", "Tắt thì trang Nhật ký hệ thống không có dòng mới.", "db primary"),
          sw("observerLogging.enabled", "Gửi sang máy theo dõi", "Tắt thì máy theo dõi không nhận nhật ký nữa. Cần cài địa chỉ và khoá máy theo dõi trên máy chủ.", "observer azure"),
          sw("observerLogging.httpAccessEnabled", "Ghi từng lượt gọi", "Gồm đường dẫn, kết quả, thời gian xử lý và loại thiết bị. Không ghi nội dung người dùng gửi.", "http access log"),
          sw("observerLogging.nightlySyncEnabled", "Đưa nhật ký về máy chính ban đêm", "Tắt thì phần đã chuyển sang máy theo dõi lúc quá tải nằm lại bên đó.", "nightly sync"),
          sw("observerLogging.runtimePushEnabled", "Gửi tình trạng máy chủ", "Tắt thì máy theo dõi không còn thấy tải máy, hàng chờ xuất và nhịp của các tiến trình.", "runtime snapshot metrics"),
          sw("observerLogging.aiAdvisorEnabled", "AI phân tích khi quá tải", "Bật thì mỗi lần chuyển sang máy theo dõi, AI xem nhanh nguyên nhân.", "burst advisor"),
        ],
        moreTitle: "Tinh chỉnh kỹ thuật",
        more: [
          log("burstReqPerMinuteThreshold", "Quá tải khi vượt", { min: 10, max: 100000, step: 10, unit: "lượt/phút" }, "", "burst req"),
          log("burstP95MsThreshold", "Quá tải khi xử lý chậm hơn", { min: 50, max: 60000, step: 50, unit: "ms" }, "", "burst p95"),
          log("burst5xxPerMinuteThreshold", "Quá tải khi lỗi vượt", { min: 1, max: 10000, unit: "lỗi/phút" }, "", "burst 5xx"),
          log("primaryQueueBurstThreshold", "Quá tải khi hàng chờ vượt", { min: 100, max: 100000, step: 100, unit: "dòng" }, "", "burst queue db"),
          log("burstCooldownMs", "Giữ chế độ quá tải trong", { min: 10000, max: 3600000, step: 10000, unit: "ms" }, "", "burst cooldown"),
          log("primaryBatchSize", "Máy chính: số dòng mỗi lần ghi", { min: 1, max: 1000, unit: "dòng" }, "", "db batch size"),
          log("primaryFlushIntervalMs", "Máy chính: ghi mỗi", { min: 500, max: 60000, step: 500, unit: "ms" }, "", "db flush interval"),
          log("primaryMaxPendingEvents", "Máy chính: hàng chờ tối đa", { min: 100, max: 100000, step: 100, unit: "dòng" }, "", "db queue"),
          log("batchSize", "Máy theo dõi: số dòng mỗi lần gửi", { min: 1, max: 1000, unit: "dòng" }, "", "observer batch size"),
          log("flushIntervalMs", "Máy theo dõi: gửi mỗi", { min: 500, max: 60000, step: 500, unit: "ms" }, "", "observer flush interval"),
          log("maxPendingEvents", "Máy theo dõi: hàng chờ tối đa", { min: 100, max: 50000, step: 100, unit: "dòng" }, "", "observer queue"),
          log("timeoutMs", "Máy theo dõi: chờ trả lời tối đa", { min: 500, max: 30000, step: 500, unit: "ms" }, "", "timeout azure"),
          log("runtimePushIntervalMs", "Gửi tình trạng máy chủ mỗi", { min: 5000, max: 300000, step: 5000, unit: "ms" }, "", "runtime snapshot interval"),
          log("nightlySyncStartHour", "Đồng bộ đêm từ", { min: 0, max: 23, unit: "giờ" }, "Theo giờ của máy chủ.", "night sync"),
          log("nightlySyncEndHour", "Đồng bộ đêm đến", { min: 0, max: 23, unit: "giờ" }, "", "night sync"),
          log("nightlySyncIntervalMs", "Mỗi lượt đồng bộ cách nhau", { min: 60000, max: 86400000, step: 60000, unit: "ms" }, "", "night sync interval"),
          log("nightlySyncLimit", "Số dòng mỗi lượt đồng bộ", { min: 1, max: 500, unit: "dòng" }, "", "night sync limit"),
          log("nightlySyncLookbackHours", "Lấy lại nhật ký trong", { min: 1, max: 168, unit: "giờ" }, "", "lookback"),
          log("aiAdvisorTimeoutMs", "AI: chờ trả lời tối đa", { min: 1000, max: 60000, step: 1000, unit: "ms" }, "", "ai timeout"),
          log("aiAdvisorMinIntervalMs", "AI: hai lần phân tích cách nhau", { min: 60000, max: 3600000, step: 60000, unit: "ms" }, "", "ai interval"),
        ],
      },
    ],
  },
];

const deburr = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

const INDEX = TOPICS.flatMap((topic) => [
  ...(topic.groups || []).flatMap((group) =>
    [...group.fields, ...(group.more || [])].map((field) => ({
      topic,
      path: field.path,
      label: field.label,
      field,
      text: deburr(
        [
          field.label,
          typeof field.hint === "string" ? field.hint : "",
          field.words,
          group.title,
          topic.title,
          field.path,
          ...(field.options || []).map((o) => o.label),
        ].join(" ")
      ),
    }))
  ),
  ...(topic.find || []).map(([path, label, words]) => ({
    topic,
    path,
    label,
    text: deburr([label, words, topic.title, path].join(" ")),
  })),
]);

const BY_PATH = new Map(INDEX.filter((x) => x.path).map((x) => [x.path, x]));
export const settingAt = (path) => BY_PATH.get(path);

// Tìm không cần dấu: mọi chữ gõ vào đều phải có mặt; có mục khớp nguyên cụm thì chỉ lấy các mục đó
export const searchSettings = (query) => {
  const words = deburr(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const phrase = INDEX.filter((x) => x.text.includes(words.join(" ")));
  return phrase.length ? phrase : INDEX.filter((x) => words.every((w) => x.text.includes(w)));
};
