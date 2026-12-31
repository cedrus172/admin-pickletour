// Hộp chi tiết một người dùng: hồ sơ, vai trò và quyền, điểm trình, căn cước, bảo mật.
/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  MenuItem,
  TextField,
} from "dreamspos/ui";
import {
  Empty,
  Fold,
  Segments,
  StatusTag,
  SwitchRow,
  Tag,
  confirmDialog,
  fmtDate,
  fmtNumber,
  fmtRating,
} from "dreamspos/kit";
import {
  useChangeUserPasswordMutation,
  useDemoteEvaluatorMutation,
  useFillCccdForUserMutation,
  usePromoteToEvaluatorMutation,
  useReviewKycMutation,
  useSetUserPhoneRequiredMutation,
  useUpdateRankingMutation,
  useUpdateUserCoachMutation,
  useUpdateUserCommentatorMutation,
  useUpdateUserInfoMutation,
  useUpdateUserRoleMutation,
  useUpdateUserStoryPermanentMutation,
  useUpdateUserSuperAdminMutation,
  useVerifyUserPhoneMutation,
} from "slices/adminApiSlice";
import NameStyleEditor from "./NameStyleEditor";
import { Person, errorText, nameOf } from "./ndShared";
import {
  GENDERS,
  GENDER_LABEL,
  KYC_STATUS,
  PROVINCES,
  isFullEvaluator,
  isSuperAdminUser,
  roleTags,
  roleText,
} from "./userConstants";

const TABS = [
  { value: "profile", label: "Hồ sơ" },
  { value: "roles", label: "Vai trò và quyền" },
  { value: "rating", label: "Điểm trình" },
  { value: "cccd", label: "Căn cước" },
  { value: "security", label: "Bảo mật" },
];

// Điểm lưu dạng số thực (2.8200000000000003): ô nhập hiện số đã làm tròn
const ratingOf = (u) => ({ single: fmtRating(u.single, "0"), double: fmtRating(u.double, "0") });
const genderOf = (g) => (GENDERS.includes(g) ? g : "unspecified");
const profileBody = (f) => ({
  name: f.name,
  nickname: f.nickname,
  phone: f.phone,
  email: f.email,
  cccd: f.cccd,
  dob: f.dob,
  gender: genderOf(f.gender),
  province: f.province,
  isPushNotificationEnabled: f.isPushNotificationEnabled !== false,
  nameStyle: f.nameStyle || { effect: "none" },
});

function ProfileTab({ form, setForm }) {
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const styled = Boolean(form.nameStyle?.effect && form.nameStyle.effect !== "none");
  const cccd = form.cccd || "";
  return (
    <>
      <div className="nd-form">
        <TextField fullWidth label="Họ tên" value={form.name || ""} onChange={set("name")} />
        <TextField
          fullWidth
          label="Biệt danh"
          value={form.nickname || ""}
          onChange={set("nickname")}
        />
        <TextField
          fullWidth
          label="Số điện thoại"
          value={form.phone || ""}
          onChange={set("phone")}
          inputProps={{ inputMode: "tel" }}
        />
        <TextField fullWidth label="Email" value={form.email || ""} onChange={set("email")} />
        <TextField
          fullWidth
          label="Số căn cước"
          value={cccd}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 12);
            setForm((f) => ({ ...f, cccd: v }));
          }}
          inputProps={{ inputMode: "numeric", maxLength: 12, pattern: "\\d{12}" }}
          helperText={
            cccd && cccd.length !== 12 ? `Cần đủ 12 chữ số, đang có ${cccd.length}` : "12 chữ số"
          }
          error={Boolean(cccd && cccd.length !== 12)}
        />
        <TextField
          fullWidth
          label="Ngày sinh"
          type="date"
          value={form.dob ? String(form.dob).slice(0, 10) : ""}
          onChange={set("dob")}
        />
        <TextField
          select
          fullWidth
          label="Giới tính"
          value={genderOf(form.gender)}
          onChange={set("gender")}
        >
          {Object.entries(GENDER_LABEL).map(([v, label]) => (
            <MenuItem key={v} value={v}>
              {label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          fullWidth
          label="Tỉnh, thành phố"
          value={form.province || ""}
          onChange={set("province")}
        >
          <MenuItem value="">Chưa chọn</MenuItem>
          {form.province && !PROVINCES.includes(form.province) ? (
            <MenuItem value={form.province}>{form.province}</MenuItem>
          ) : null}
          {PROVINCES.map((p) => (
            <MenuItem key={p} value={p}>
              {p}
            </MenuItem>
          ))}
        </TextField>
      </div>
      <div style={{ marginTop: 8 }}>
        <SwitchRow
          label="Nhận thông báo đẩy"
          hint="Tắt thì điện thoại của người này không nhận thông báo từ PickleTour."
          checked={form.isPushNotificationEnabled !== false}
          onChange={(v) => setForm((f) => ({ ...f, isPushNotificationEnabled: v }))}
        />
      </div>
      <Fold title="Hiệu ứng tên hiển thị" open={styled}>
        <NameStyleEditor
          value={form.nameStyle}
          sampleName={form.nickname || form.name}
          onChange={(ns) => setForm((f) => ({ ...f, nameStyle: ns }))}
        />
      </Fold>
    </>
  );
}

function RolesTab({ user, run, patch, canManageSuperAdmin, isSelf }) {
  const [updateRole] = useUpdateUserRoleMutation();
  const [updateSuper] = useUpdateUserSuperAdminMutation();
  const [updateCoach] = useUpdateUserCoachMutation();
  const [updateCommentator] = useUpdateUserCommentatorMutation();
  const [updateStory] = useUpdateUserStoryPermanentMutation();
  const [promote] = usePromoteToEvaluatorMutation();
  const [demote] = useDemoteEvaluatorMutation();
  const [busy, setBusy] = useState("");
  const isSuper = isSuperAdminUser(user);

  const apply = async (key, next, promise, message) => {
    setBusy(key);
    const { ok } = await run(promise, message);
    if (ok) patch(next);
    setBusy("");
  };
  const changeRole = async (role) => {
    if (role === user.role) return;
    if (role === "admin" || user.role === "admin") {
      const yes = await confirmDialog({
        title: role === "admin" ? "Cho người này làm quản trị viên?" : "Thu quyền quản trị viên?",
        text:
          role === "admin"
            ? `${nameOf(user)} sẽ vào được trang quản trị này.`
            : `${nameOf(user)} sẽ không vào được trang quản trị nữa.`,
        confirm: role === "admin" ? "Cho làm quản trị viên" : "Thu quyền",
        danger: role !== "admin",
      });
      if (!yes) return;
    }
    await apply(
      "role",
      { role },
      updateRole({ id: user._id, role }).unwrap(),
      `Đã đổi vai trò thành ${roleText(role).toLowerCase()}`
    );
  };

  return (
    <>
      <div className="nd-block">
        <h6>Vai trò chính</h6>
        <p>Mỗi người có một vai trò. Thay đổi có hiệu lực ngay.</p>
        <TextField
          select
          fullWidth
          value={user.role || "user"}
          disabled={Boolean(busy) || (!canManageSuperAdmin && isSuper)}
          inputProps={{ "aria-label": "Vai trò chính" }}
          onChange={(e) => changeRole(e.target.value)}
          helperText={
            !canManageSuperAdmin && isSuper
              ? "Chỉ quản trị cấp cao mới đổi được vai trò của người này."
              : undefined
          }
        >
          <MenuItem value="user">Người dùng</MenuItem>
          <MenuItem value="referee">Trọng tài</MenuItem>
          <MenuItem value="admin">Quản trị viên</MenuItem>
          {user.role === "courtOwner" ? (
            <MenuItem value="courtOwner" disabled>
              Chủ sân
            </MenuItem>
          ) : null}
        </TextField>
      </div>
      <div className="nd-block">
        <h6>Quyền thêm</h6>
        <p>Bật được cùng lúc với mọi vai trò. Gạt công tắc là áp dụng ngay.</p>
        <SwitchRow
          label="Chấm trình toàn quốc"
          hint="Được chấm điểm trình cho vận động viên ở mọi tỉnh. Tắt sẽ xoá hết phạm vi chấm của người này."
          checked={isFullEvaluator(user)}
          disabled={Boolean(busy)}
          onChange={(on) =>
            apply(
              "evaluator",
              {
                evaluator: on
                  ? { enabled: true, gradingScopes: { provinces: PROVINCES, sports: [] } }
                  : { enabled: false, gradingScopes: { provinces: [], sports: [] } },
              },
              on
                ? promote({ idOrEmail: user._id, provinces: PROVINCES, sports: [] }).unwrap()
                : demote({ id: user._id, body: { toRole: "user" } }).unwrap(),
              on ? "Đã cho chấm trình toàn quốc" : "Đã thu quyền chấm trình"
            )
          }
        />
        <SwitchRow
          label="Huấn luyện viên"
          hint="Được tính là huấn luyện viên trên PickleTour."
          checked={Boolean(user.isCoach)}
          disabled={Boolean(busy)}
          onChange={(on) =>
            apply(
              "coach",
              { isCoach: on },
              updateCoach({ id: user._id, isCoach: on }).unwrap(),
              on ? "Đã bật quyền huấn luyện viên" : "Đã tắt quyền huấn luyện viên"
            )
          }
        />
        <SwitchRow
          label="Bình luận viên"
          hint="Được vào trang điều khiển trực tiếp, chỉ để bình luận."
          checked={Boolean(user.isCommentator)}
          disabled={Boolean(busy)}
          onChange={(on) =>
            apply(
              "commentator",
              { isCommentator: on },
              updateCommentator({ id: user._id, isCommentator: on }).unwrap(),
              on ? "Đã bật quyền bình luận viên" : "Đã tắt quyền bình luận viên"
            )
          }
        />
        <SwitchRow
          label="Story vĩnh viễn"
          hint="Dành cho nhãn hàng, đối tác. Tắt thì story đăng mới chỉ hiện 24 giờ."
          checked={Boolean(user.storyPermanent)}
          disabled={Boolean(busy)}
          onChange={(on) =>
            apply(
              "story",
              { storyPermanent: on },
              updateStory({ id: user._id, storyPermanent: on }).unwrap(),
              on
                ? "Đã cấp quyền đăng story vĩnh viễn"
                : "Đã thu quyền story vĩnh viễn, story mới chỉ hiện 24 giờ"
            )
          }
        />
        {canManageSuperAdmin ? (
          <SwitchRow
            label="Quản trị cấp cao"
            hint={
              isSelf && isSuper
                ? "Bạn không thể tự gỡ quyền của chính mình."
                : "Được cấp và thu quyền quản trị của người khác."
            }
            checked={isSuper}
            disabled={Boolean(busy) || (isSelf && isSuper)}
            onChange={async (on) => {
              const yes = await confirmDialog({
                title: on ? "Cấp quyền quản trị cấp cao?" : "Thu quyền quản trị cấp cao?",
                text: on
                  ? `${nameOf(user)} sẽ quản lý được mọi quản trị viên khác.`
                  : `${nameOf(user)} vẫn là quản trị viên nhưng không quản lý được người khác nữa.`,
                confirm: on ? "Cấp quyền" : "Thu quyền",
                danger: true,
              });
              if (!yes) return;
              apply(
                "super",
                { isSuperUser: on, isSuperAdmin: on, ...(on ? { role: "admin" } : null) },
                updateSuper({ id: user._id, isSuperUser: on }).unwrap(),
                on ? "Đã cấp quyền quản trị cấp cao" : "Đã thu quyền quản trị cấp cao"
              );
            }}
          />
        ) : null}
      </div>
    </>
  );
}

function RatingTab({ rating, setRating }) {
  return (
    <>
      <div className="nd-form">
        {[
          ["single", "Điểm đơn"],
          ["double", "Điểm đôi"],
        ].map(([k, label]) => (
          <TextField
            key={k}
            fullWidth
            label={label}
            type="number"
            inputProps={{ step: "0.001", min: 0 }}
            value={rating[k]}
            onChange={(e) => setRating((r) => ({ ...r, [k]: e.target.value }))}
          />
        ))}
      </div>
      <p className="nd-sub" style={{ marginTop: 12 }}>
        Điểm mới thay ngay điểm đang dùng, được ghi vào lịch sử chấm trình dưới tên bạn và tính là
        đã có người chấm.
      </p>
    </>
  );
}

const CCCD_FIELDS = [
  ["Họ tên", "name"],
  ["Ngày sinh", "dob"],
  ["Giới tính", "gender"],
  ["Tỉnh, thành phố", "province"],
  ["Số căn cước", "cccd"],
];
const showField = (key, v) => {
  if (v === null || v === undefined || v === "") return "";
  if (key === "dob") return fmtDate(v, String(v));
  if (key === "gender") return GENDER_LABEL[v] || String(v);
  return String(v).trim();
};

function CccdTab({ user, onZoom, ocr, readImage, applyOcr, applying }) {
  const front = user.cccdImages?.front;
  const extracted = ocr.data?.extracted;
  return (
    <div className="kit-stack">
      {front ? (
        <div className="nd-ids">
          {["front", "back"].map((side) => {
            const label = side === "front" ? "Mặt trước" : "Mặt sau";
            const src = user.cccdImages?.[side];
            return (
              <figure key={side}>
                {src ? (
                  <button
                    type="button"
                    aria-label={`Phóng to ${label.toLowerCase()}`}
                    onClick={() => onZoom(src)}
                  >
                    <img src={src} alt={`Căn cước ${label.toLowerCase()}`} />
                  </button>
                ) : (
                  <Empty icon="image_not_supported" title="Chưa có ảnh" />
                )}
                <figcaption>{label}</figcaption>
              </figure>
            );
          })}
        </div>
      ) : (
        <Empty
          icon="badge"
          title="Chưa gửi ảnh căn cước"
          text="Khi người này gửi ảnh trong ứng dụng, bạn duyệt hoặc từ chối ở đây."
        />
      )}
      {user.note ? <Alert severity="info">Ghi chú: {user.note}</Alert> : null}
      {ocr.error ? <Alert severity="error">Chưa đọc được ảnh. {ocr.error}</Alert> : null}
      <div>
        <div className="nd-who" style={{ marginBottom: 8 }}>
          <div>
            <strong>Đối chiếu với hồ sơ</strong>
            <div className="nd-sub">
              {extracted
                ? "Chỗ khác nhau được đánh dấu. Áp dụng thì hồ sơ đổi theo ảnh."
                : "Để máy đọc chữ trên ảnh rồi so với hồ sơ. Chưa ghi gì cho tới khi bạn áp dụng."}
            </div>
          </div>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            disabled={ocr.loading || applying || !front}
            startIcon={<Icon>document_scanner</Icon>}
            onClick={readImage}
          >
            {ocr.loading ? "Đang đọc ảnh…" : extracted ? "Đọc lại ảnh" : "Đọc ảnh căn cước"}
          </Button>
        </div>
        <div className="nd-scroll">
          <table className="kit-table">
            <thead>
              <tr>
                <th>Thông tin</th>
                <th>Trong hồ sơ</th>
                {extracted ? <th>Đọc từ ảnh</th> : null}
              </tr>
            </thead>
            <tbody>
              {CCCD_FIELDS.map(([label, key]) => {
                const cur = showField(key, user[key]);
                const read = showField(key, extracted?.[key]);
                return (
                  <tr key={key}>
                    <td className="nd-sub">{label}</td>
                    <td className="kit-num">{cur || "—"}</td>
                    {extracted ? (
                      <td className="kit-num">
                        <span className="nd-tags">
                          {read || "Không đọc được"}
                          {read && read !== cur ? (
                            <Tag tone={cur ? "warn" : "good"}>{cur ? "Khác" : "Mới có"}</Tag>
                          ) : null}
                        </span>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {extracted ? (
          <div className="kit-row" style={{ justifyContent: "flex-end", marginTop: 12 }}>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              disabled={applying}
              onClick={() => applyOcr(false)}
            >
              Chỉ điền ô trống
            </Button>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              disabled={applying}
              onClick={() => applyOcr(true)}
            >
              {applying ? "Đang ghi…" : "Ghi đè hồ sơ theo ảnh"}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function PasswordField({ label, value, onChange, error }) {
  const [show, setShow] = useState(false);
  return (
    <TextField
      fullWidth
      label={label}
      type={show ? "text" : "password"}
      autoComplete="new-password"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      error={Boolean(error)}
      helperText={error || " "}
      InputProps={{
        endAdornment: (
          <InputAdornment position="end">
            <IconButton
              edge="end"
              aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              onClick={() => setShow((s) => !s)}
            >
              <Icon fontSize="small">{show ? "visibility_off" : "visibility"}</Icon>
            </IconButton>
          </InputAdornment>
        ),
      }}
    />
  );
}

function SecurityTab({ user, run, patch, onResetNickname, resettingNickname, onRestore, onDelete }) {
  const [verifyPhone, { isLoading: verifying }] = useVerifyUserPhoneMutation();
  const [setRequired, { isLoading: requiring }] = useSetUserPhoneRequiredMutation();
  const [changePassword, { isLoading: changing }] = useChangeUserPasswordMutation();
  const [pass, setPass] = useState("");
  const [again, setAgain] = useState("");
  const canChange = pass.length >= 6 && again === pass && !changing;

  const doVerify = async (verified) => {
    const { ok, res } = await run(
      verifyPhone({ id: user._id, verified }).unwrap(),
      verified ? "Đã xác minh số điện thoại" : "Đã bỏ xác minh số điện thoại"
    );
    if (ok) patch({ phoneVerified: verified, ...(verified && res?.phone ? { phone: res.phone } : null) });
  };
  const doRequire = async (required) => {
    const { ok } = await run(
      setRequired({ id: user._id, required }).unwrap(),
      required ? "Đã bắt buộc xác minh số điện thoại" : "Đã bỏ yêu cầu xác minh"
    );
    if (ok) patch({ phoneVerificationRequired: required });
  };

  return (
    <>
      <div className="nd-block">
        <div className="nd-who" style={{ marginBottom: 0 }}>
          <div>
            <h6>Số điện thoại</h6>
            <div className="nd-tags">
              <span className="kit-num">{user.phone || "Chưa có số điện thoại"}</span>
              {user.phone ? (
                <Tag tone={user.phoneVerified ? "good" : "warn"}>
                  {user.phoneVerified ? "Đã xác minh" : "Chưa xác minh"}
                </Tag>
              ) : null}
            </div>
          </div>
          {user.phoneVerified ? (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              disabled={verifying}
              onClick={() => doVerify(false)}
            >
              Bỏ xác minh
            </Button>
          ) : (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              disabled={verifying || !user.phone}
              onClick={() => doVerify(true)}
            >
              Xác minh giúp, không cần mã OTP
            </Button>
          )}
        </div>
        <SwitchRow
          label="Bắt buộc xác minh số điện thoại"
          hint={
            user.phoneVerified && !user.phoneVerificationRequired
              ? "Số này đã xác minh nên không cần bắt buộc."
              : "Người này phải xác minh qua Zalo mới dùng tiếp được ứng dụng."
          }
          checked={Boolean(user.phoneVerificationRequired)}
          disabled={requiring || (user.phoneVerified && !user.phoneVerificationRequired)}
          onChange={doRequire}
        />
      </div>
      <div className="nd-block">
        <h6>Đặt mật khẩu mới</h6>
        <p>Dùng khi người này quên mật khẩu. Mật khẩu cũ hết dùng được ngay.</p>
        <div className="nd-form">
          <PasswordField
            label="Mật khẩu mới"
            value={pass}
            onChange={setPass}
            error={pass && pass.length < 6 ? "Tối thiểu 6 ký tự" : ""}
          />
          <PasswordField
            label="Gõ lại mật khẩu mới"
            value={again}
            onChange={setAgain}
            error={again && again !== pass ? "Chưa khớp với mật khẩu mới" : ""}
          />
        </div>
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          disabled={!canChange}
          onClick={async () => {
            const { ok } = await run(
              changePassword({ id: user._id, body: { newPassword: pass } }).unwrap(),
              "Đã đổi mật khẩu"
            );
            if (ok) {
              setPass("");
              setAgain("");
            }
          }}
        >
          {changing ? "Đang đổi…" : "Đổi mật khẩu"}
        </Button>
      </div>
      <div className="nd-block">
        <div className="nd-who" style={{ marginBottom: 0 }}>
          <div>
            <h6>Đổi biệt danh</h6>
            <div className="nd-sub">
              {user.nicknameChangedAt
                ? `Lần đổi gần nhất: ${fmtDate(user.nicknameChangedAt)}. Có thể cho đổi lại mà không phải chờ.`
                : "Chưa từng đổi biệt danh nên đổi được ngay."}
            </div>
          </div>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            disabled={!user.nicknameChangedAt || resettingNickname}
            onClick={() => onResetNickname(user)}
          >
            Cho đổi biệt danh ngay
          </Button>
        </div>
      </div>
      <div className="nd-block">
        <div className="nd-who" style={{ marginBottom: 0 }}>
          <div>
            <h6>{user.isDeleted ? "Tài khoản đã bị xoá" : "Xoá tài khoản"}</h6>
            <div className="nd-sub">
              {user.isDeleted
                ? "Khôi phục để người này đăng nhập lại được. Xoá hẳn thì không lấy lại được."
                : "Xoá hẳn khỏi hệ thống, không lấy lại được."}
            </div>
          </div>
          <div className="kit-row">
            {user.isDeleted ? (
              <Button size="small" variant="outlined" color="inherit" onClick={() => onRestore(user)}>
                Khôi phục tài khoản
              </Button>
            ) : null}
            <Button size="small" variant="outlined" color="error" onClick={() => onDelete(user)}>
              Xoá hẳn
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}

export default function UserDialog({
  user,
  tab,
  setTab,
  autoRead,
  onClose,
  onPatch,
  refetch,
  canManageSuperAdmin,
  isSelf,
  onPcoin,
  onResetNickname,
  resettingNickname,
  onRestore,
  onDelete,
}) {
  const [form, setForm] = useState(() => ({ ...user }));
  const [rating, setRating] = useState(() => ratingOf(user));
  const [zoom, setZoom] = useState(null);
  const [ocr, setOcr] = useState({ loading: false, data: null, error: null });
  const [applying, setApplying] = useState(false);
  const [updateInfo, { isLoading: savingInfo }] = useUpdateUserInfoMutation();
  const [updateRanking, { isLoading: savingRating }] = useUpdateRankingMutation();
  const [reviewKyc, { isLoading: reviewing }] = useReviewKycMutation();
  const [fillCccd] = useFillCccdForUserMutation();

  const run = async (promise, message) => {
    try {
      const res = await promise;
      toast.success(message);
      refetch();
      return { ok: true, res };
    } catch (err) {
      toast.error(errorText(err));
      return { ok: false };
    }
  };

  const readImage = async () => {
    setOcr({ loading: true, data: null, error: null });
    try {
      const data = await fillCccd({ id: user._id, dryRun: true }).unwrap();
      setOcr({ loading: false, data, error: null });
    } catch (e) {
      setOcr({ loading: false, data: null, error: errorText(e) });
    }
  };
  useEffect(() => {
    if (autoRead) readImage();
  }, []);

  const applyOcr = async (overwrite) => {
    if (overwrite) {
      const yes = await confirmDialog({
        title: "Ghi đè hồ sơ theo ảnh căn cước?",
        text: "Họ tên, ngày sinh, giới tính, tỉnh và số căn cước đang có sẽ bị thay bằng thông tin đọc từ ảnh.",
        confirm: "Ghi đè",
        danger: true,
      });
      if (!yes) return;
    }
    setApplying(true);
    try {
      const r = await fillCccd({ id: user._id, dryRun: false, overwrite }).unwrap();
      if (r?.changed) toast.success("Đã cập nhật hồ sơ theo ảnh căn cước");
      else toast.info("Hồ sơ đã khớp với ảnh, không có gì thay đổi");
      refetch();
      onClose();
    } catch (e) {
      toast.error(`Chưa áp dụng được. ${errorText(e)}`);
      setApplying(false);
    }
  };

  const dirty =
    JSON.stringify(profileBody(form)) !== JSON.stringify(profileBody(user)) ||
    JSON.stringify(rating) !== JSON.stringify(ratingOf(user));
  const close = async () => {
    if (dirty) {
      const yes = await confirmDialog({
        title: "Bỏ thay đổi chưa lưu?",
        text: "Hồ sơ hoặc điểm trình đang sửa sẽ không được lưu.",
        confirm: "Bỏ thay đổi",
        cancel: "Sửa tiếp",
        danger: true,
      });
      if (!yes) return;
    }
    onClose();
  };

  const saveProfile = async () => {
    const { ok } = await run(
      updateInfo({ id: user._id, body: profileBody(form) }).unwrap(),
      "Đã lưu hồ sơ"
    );
    if (ok) onPatch(profileBody(form));
  };
  const saveRating = async () => {
    const next = { single: Number(rating.single), double: Number(rating.double) };
    const { ok } = await run(
      updateRanking({ id: user._id, ...next }).unwrap(),
      "Đã cập nhật điểm trình"
    );
    if (ok) {
      onPatch(next);
      setRating(ratingOf(next));
    }
  };
  const review = async (action) => {
    if (action === "reject") {
      const yes = await confirmDialog({
        title: "Từ chối căn cước này?",
        text: `${nameOf(user)} sẽ nhận thông báo và phải gửi lại ảnh.`,
        confirm: "Từ chối",
        danger: true,
      });
      if (!yes) return;
    }
    const { ok } = await run(
      reviewKyc({ id: user._id, action }).unwrap(),
      action === "approve" ? "Đã duyệt căn cước" : "Đã từ chối căn cước"
    );
    if (ok) onClose();
  };

  // Sửa ở thẻ khác làm đổi bản đang mở (ví dụ số điện thoại vừa chuẩn hoá): giữ ô đang gõ khớp theo
  const patch = (p) => {
    onPatch(p);
    if (p.phone) setForm((f) => (f.phone === user.phone ? { ...f, phone: p.phone } : f));
  };

  return (
    <>
      <Dialog open onClose={close} maxWidth="md" fullWidth aria-labelledby="nd-user-title">
        <DialogTitle id="nd-user-title">Chi tiết người dùng</DialogTitle>
        <DialogContent>
          <div className="nd-who">
            <Person
              user={user}
              size="lg"
              sub={[user.nickname, user.phone, user.email].filter(Boolean).join(" · ")}
            >
              <div className="nd-tags" style={{ marginTop: 6 }}>
                {user.isDeleted ? <Tag tone="bad">Đã xoá</Tag> : null}
                {roleTags(user).map((t) => (
                  <Tag key={t.label} tone={t.tone}>
                    {t.label}
                  </Tag>
                ))}
              </div>
            </Person>
            <Button size="small" variant="outlined" color="inherit" onClick={() => onPcoin(user)}>
              {fmtNumber(user.pcoin)} PCoin, nạp hoặc trừ
            </Button>
          </div>
          <div style={{ marginBottom: 18 }}>
            <Segments label="Phần thông tin" value={tab} onChange={setTab} options={TABS} />
          </div>
          <div className="nd-body">
            {tab === "profile" ? <ProfileTab form={form} setForm={setForm} /> : null}
            {tab === "roles" ? (
              <RolesTab
                user={user}
                run={run}
                patch={patch}
                canManageSuperAdmin={canManageSuperAdmin}
                isSelf={isSelf}
              />
            ) : null}
            {tab === "rating" ? <RatingTab rating={rating} setRating={setRating} /> : null}
            {tab === "cccd" ? (
              <div className="kit-stack">
                <div className="nd-tags">
                  Trạng thái
                  <StatusTag map={KYC_STATUS} value={user.cccdStatus || "unverified"} />
                </div>
                <CccdTab
                  user={user}
                  onZoom={setZoom}
                  ocr={ocr}
                  readImage={readImage}
                  applyOcr={applyOcr}
                  applying={applying}
                />
              </div>
            ) : null}
            {tab === "security" ? (
              <SecurityTab
                user={user}
                run={run}
                patch={patch}
                onResetNickname={onResetNickname}
                resettingNickname={resettingNickname}
                onRestore={onRestore}
                onDelete={onDelete}
              />
            ) : null}
          </div>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={close}>
            Đóng
          </Button>
          {tab === "profile" ? (
            <Button variant="contained" disabled={savingInfo} onClick={saveProfile}>
              {savingInfo ? "Đang lưu…" : "Lưu hồ sơ"}
            </Button>
          ) : null}
          {tab === "rating" ? (
            <Button
              variant="contained"
              disabled={savingRating || rating.single === "" || rating.double === ""}
              onClick={saveRating}
            >
              {savingRating ? "Đang lưu…" : "Lưu điểm trình"}
            </Button>
          ) : null}
          {tab === "cccd" && user.cccdImages?.front ? (
            <>
              <Button
                variant="outlined"
                color="error"
                disabled={reviewing}
                onClick={() => review("reject")}
              >
                Từ chối
              </Button>
              <Button variant="contained" disabled={reviewing} onClick={() => review("approve")}>
                Duyệt căn cước
              </Button>
            </>
          ) : null}
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(zoom)} onClose={() => setZoom(null)} maxWidth="lg">
        {zoom ? (
          <button
            type="button"
            aria-label="Đóng ảnh phóng to"
            onClick={() => setZoom(null)}
            style={{ border: 0, padding: 0, background: "none", cursor: "zoom-out" }}
          >
            <img
              src={zoom}
              alt="Ảnh căn cước phóng to"
              style={{ display: "block", maxWidth: "100%", maxHeight: "86vh", margin: "auto" }}
            />
          </button>
        ) : null}
      </Dialog>
    </>
  );
}
