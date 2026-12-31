// src/layouts/tournament/TournamentFormPage.jsx
// Biểu mẫu dùng chung cho tạo mới (/new) và sửa giải (/:id/edit). Dữ liệu và kiểm tra nằm ở
// tournamentFormModel.js. Mọi mục luôn được vẽ sẵn, danh sách mục bên trái chỉ để cuộn tới.
/* eslint-disable react/prop-types */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Autocomplete from "@mui/material/Autocomplete";
import Icon from "@mui/material/Icon";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DateTimePicker } from "@mui/x-date-pickers/DateTimePicker";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import dayjs from "dayjs";
import ReactQuill from "react-quill";
import "react-quill/dist/quill.snow.css";
import { toast } from "react-toastify";

import { Alert, Button, Chip, InputAdornment, Skeleton, Slider, TextField } from "dreamspos/ui";
import { Fold, PageTop, Section, SwitchRow, Tag, confirmDialog } from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useCheckTournamentEventSlugQuery,
  useCreateTournamentMutation,
  useGetAdminTournamentQuery,
  useUpdateTournamentMutation,
  useUploadAvatarMutation,
  useUploadTournamentImageMutation,
} from "slices/tournamentsApiSlice";
import { useLazySearchUsersQuery } from "slices/adminUsersApiSlice";
import { useListCourtClustersQuery } from "slices/courtClustersApiSlice";
import TournamentTabs from "./TournamentTabs";
import {
  BANKS_INDEX,
  DMYHMS,
  FORM_SECTIONS,
  MAX_IMG_SIZE,
  SLUG_OK,
  VN_PROVINCES,
  YMDHMS,
  ageRangeOf,
  autoGenerateTournamentCodeFromName,
  buildPayload,
  captainOptionLabel,
  changedSections,
  emptyForm,
  filterBankOptions,
  formFromTournament,
  formatMoney,
  isValidYmdHms,
  mergeUserOptions,
  normalizeLocationText,
  onlyDigits,
  timeWarnings,
  toEntityId,
  toSlug,
  userOptionId,
  validateForm,
} from "./tournamentFormModel";
import "./tournamentForm.css";

export { SEPAY_BANKS } from "./tournamentFormModel";

const SITE = "https://pickletour.vn/tournament/";
const DRIVE_FOLDER = /drive\.google\.com\/(drive\/)?(u\/\d+\/)?folders\/|[?&]id=/;
const QUILL_FORMATS = [
  "header",
  "bold",
  "italic",
  "underline",
  "strike",
  "list",
  "bullet",
  "indent",
  "link",
  "blockquote",
  "code-block",
  "align",
  "color",
  "background",
  "image",
];

const partId = (key) => `tf-${key}`;
const sectionOf = (key) => FORM_SECTIONS.find((s) => s.key === key);
const errorText = (e, fallback) => e?.data?.message || e?.error || fallback;

/* ── Các khối nhỏ của biểu mẫu ── */
function Part({ name, desc, children }) {
  return (
    <div className="tf-part" id={partId(name)}>
      <Section title={sectionOf(name).label} desc={desc}>
        <div className="kit-stack">{children}</div>
      </Section>
    </div>
  );
}

function Choice({ name, label, value, onChange, options, hideLabel }) {
  return (
    <div role="radiogroup" aria-label={label} data-choice={name}>
      {hideLabel ? null : <span className="tf-legend">{label}</span>}
      <div className="tf-choice">
        {options.map((o) => (
          <label key={o.value} data-on={o.value === value || undefined}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
            />
            <strong>{o.label}</strong>
            {o.hint ? <small>{o.hint}</small> : null}
          </label>
        ))}
      </div>
    </div>
  );
}

function Cover({ src }) {
  const [broken, setBroken] = useState("");
  if (!src || broken === src) {
    return (
      <span>
        <Icon>image</Icon>
        {src ? "Không mở được ảnh này" : "Chưa có ảnh"}
      </span>
    );
  }
  return (
    <img src={src} alt="Ảnh đại diện giải" referrerPolicy="no-referrer" onError={() => setBroken(src)} />
  );
}

// Mã nhóm giải: các nội dung nhập CÙNG một mã được gom thành một nhóm, có trang tổng quan, video, album
function EventSlugField({ value, tournamentId, onChange }) {
  const slug = String(value || "");
  const valid = !slug || SLUG_OK.test(slug);
  const { data, isFetching } = useCheckTournamentEventSlugQuery(
    { slug, exclude: tournamentId || "" },
    { skip: !slug || !SLUG_OK.test(slug) }
  );
  const others = data?.tournaments || [];
  let used = "Chưa giải nào khác dùng mã này, đây sẽ là nội dung đầu tiên của nhóm.";
  if (isFetching) used = "Đang kiểm tra mã…";
  else if (others.length) used = `${others.length} giải khác đang dùng mã này và sẽ chung nhóm:`;
  return (
    <div>
      <TextField
        fullWidth
        label="Mã nhóm giải"
        placeholder="Ví dụ: thanhnamtour3"
        value={slug}
        onChange={(e) => onChange(toSlug(e.target.value))}
        error={!valid}
        helperText={
          valid
            ? "Nhập cùng một mã cho mọi nội dung của giải để gom thành một nhóm, có chung trang tổng quan, video và album. Để trống nếu giải chỉ có một nội dung."
            : "Mã cần từ 2 đến 40 ký tự, chỉ gồm chữ thường không dấu, số và dấu gạch ngang."
        }
      />
      {slug && valid ? (
        <div className="kit-sub" style={{ marginTop: 8 }}>
          Trang nhóm:{" "}
          <a className="tf-link" href={SITE + slug} target="_blank" rel="noopener noreferrer">
            {SITE + slug}
          </a>
          {", thêm "}
          <b>/videos</b> để xem video, <b>/album</b> để xem ảnh.
          <br />
          {used}
          {others.length && !isFetching ? (
            <ul className="kit-ask-list">
              {others.map((t) => (
                <li key={t._id}>{t.name}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function FormSkeleton() {
  return (
    <div className="kit-stack" aria-busy="true" aria-label="Đang tải thông tin giải">
      {[190, 260, 170].map((h) => (
        <div className="kit-card" key={h}>
          <div className="kit-card-body">
            <Skeleton width={180} height={26} />
            <Skeleton variant="rounded" height={h} style={{ marginTop: 12 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

const leaveOk = () =>
  confirmDialog({
    title: "Rời trang khi chưa lưu?",
    text: "Những thay đổi bạn vừa nhập sẽ mất.",
    confirm: "Rời trang",
    cancel: "Ở lại",
    danger: true,
  });

export default function TournamentFormPage() {
  const { id } = useParams(); // không có hoặc "new" là tạo mới
  const isEdit = !!id && id !== "new";
  const {
    data: tour,
    isLoading,
    isFetching,
    error: loadError,
    refetch,
  } = useGetAdminTournamentQuery(id, { skip: !isEdit });
  const [createTour, { isLoading: creating }] = useCreateTournamentMutation();
  const [updateTour, { isLoading: updating }] = useUpdateTournamentMutation();
  const [uploadAvatar] = useUploadAvatarMutation();
  const [uploadTournamentImage] = useUploadTournamentImageMutation();
  const { data: courtClusters = [] } = useListCourtClustersQuery();
  const [searchUsers, { data: searchedUsers = [], isFetching: searchingCaptains }] =
    useLazySearchUsersQuery();
  const navigate = useNavigate();

  const [nowStr] = useState(() => dayjs().format(YMDHMS));
  const [form, setForm] = useState(() => emptyForm(nowStr));
  // Gói dữ liệu lúc vừa tải xong, để biết có gì chưa lưu
  const [base, setBase] = useState(() => JSON.stringify(buildPayload(emptyForm(nowStr))));
  const [problem, setProblem] = useState(null); // { field, section, message }
  const [active, setActive] = useState(FORM_SECTIONS[0].key);
  const [captainOptions, setCaptainOptions] = useState([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);
  const navRef = useRef(null);
  const captainTimer = useRef(null);
  const contactQuillRef = useRef(null);
  const contentQuillRef = useRef(null);

  const loading = isEdit && (isLoading || isFetching || (!tour && !loadError));
  const saving = creating || updating;

  const patch = useCallback((next) => {
    setForm((prev) => ({ ...prev, ...next }));
    setProblem((p) => (p && p.field in next ? null : p));
  }, []);
  const onChange = (e) => {
    const { name, value } = e.target;
    patch({ [name]: name === "code" ? value.toUpperCase() : value });
  };

  /* ── Nạp giải vào biểu mẫu ── */
  useEffect(() => {
    if (!tour) return;
    const next = formFromTournament(tour, nowStr);
    setForm(next);
    setBase(JSON.stringify(buildPayload(next)));
    setProblem(null);
    setCaptainOptions((prev) =>
      mergeUserOptions(
        prev,
        next.teamFactions.map((item) => item?.captainUser)
      )
    );
  }, [tour]);

  /* ── Thay đổi chưa lưu ── */
  const payload = useMemo(() => buildPayload(form), [form]);
  const changed = useMemo(() => changedSections(base, payload), [base, payload]);
  const dirty = !loading && changed.length > 0;

  useEffect(() => {
    if (!dirty) return undefined;
    const stay = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    // Bấm sang trang khác ở menu trái, đường dẫn, nút trên đầu: hỏi trước. TournamentTabs có guard riêng.
    const onLink = async (e) => {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.("a[href]");
      if (!a || a.target === "_blank" || a.origin !== window.location.origin) return;
      if (a.closest(".kit-tabs, .tf-editor") || a.getAttribute("href").startsWith("#")) return;
      e.preventDefault();
      e.stopPropagation();
      if (await leaveOk()) navigate(a.pathname + a.search + a.hash);
    };
    window.addEventListener("beforeunload", stay);
    document.addEventListener("click", onLink, true);
    return () => {
      window.removeEventListener("beforeunload", stay);
      document.removeEventListener("click", onLink, true);
    };
  }, [dirty, navigate]);

  const goAway = async (go) => {
    if (dirty && !(await leaveOk())) return;
    go();
  };

  /* ── Danh sách mục: cuộn tới, sáng theo mục đang xem ── */
  const scrollToPart = (key) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setActive(key);
    document
      .getElementById(partId(key))
      ?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  };
  useEffect(() => {
    if (loading) return undefined;
    let frame = 0;
    const read = () => {
      const atEnd =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const seen = FORM_SECTIONS.filter((s) => {
        const el = document.getElementById(partId(s.key));
        return el && el.getBoundingClientRect().top < 180;
      });
      const now = atEnd && window.scrollY > 0 ? FORM_SECTIONS[FORM_SECTIONS.length - 1] : seen.pop();
      setActive((now || FORM_SECTIONS[0]).key);
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, [loading]);

  // Màn hẹp: danh sách mục là một dải ngang, kéo mục đang xem vào tầm nhìn
  useEffect(() => {
    const bar = navRef.current;
    const on = bar?.querySelector("[aria-current]");
    if (on) bar.scrollLeft = on.offsetLeft - bar.offsetLeft - 40;
  }, [active]);

  /* ── Bản đồ: chỉ hiện khi địa điểm chưa đổi so với lần máy chủ định vị ── */
  const lat = Number(tour?.locationGeo?.lat);
  const lon = Number(tour?.locationGeo?.lon);
  const hasMap =
    isEdit &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    normalizeLocationText(form.location) === normalizeLocationText(tour?.location || "");

  /* ── Đội trưởng của giải đồng đội ── */
  useEffect(() => {
    const list = [searchedUsers, searchedUsers?.items, searchedUsers?.data].find(Array.isArray) || [];
    if (list.length) setCaptainOptions((prev) => mergeUserOptions(prev, list));
  }, [searchedUsers]);
  useEffect(() => () => clearTimeout(captainTimer.current), []);
  const searchCaptain = (value) => {
    const keyword = String(value || "").trim();
    clearTimeout(captainTimer.current);
    if (keyword.length < 2) return;
    captainTimer.current = setTimeout(() => searchUsers({ q: keyword, limit: 12 }), 250);
  };
  const captainChoices = useMemo(
    () =>
      mergeUserOptions(
        captainOptions,
        form.teamFactions.map((item) => item?.captainUser)
      ),
    [captainOptions, form.teamFactions]
  );
  const updateFaction = (index, next) =>
    patch({
      teamFactions: form.teamFactions.map((item, i) => (i === index ? { ...item, ...next } : item)),
    });

  /* ── Tải ảnh ── */
  const uploadImage = async (file, kind = "editor") => {
    if (!file) return null;
    if (!file.type?.startsWith("image/")) {
      toast.error("Tệp này không phải ảnh. Chọn ảnh PNG, JPG hoặc WebP.");
      return null;
    }
    if (file.size > MAX_IMG_SIZE) {
      toast.error("Ảnh nặng hơn 10 MB. Chọn ảnh nhỏ hơn.");
      return null;
    }
    try {
      setUploading(true);
      const res = await (kind === "tournament" ? uploadTournamentImage(file) : uploadAvatar(file)).unwrap();
      const url = res?.url || res?.path || res?.secure_url || res?.data?.url || res?.data?.path || "";
      if (!url) throw new Error("Máy chủ không trả về đường dẫn ảnh, thử tải lại ảnh.");
      return url;
    } catch (err) {
      toast.error(err?.data?.message || err?.message || "Chưa tải được ảnh lên");
      return null;
    } finally {
      setUploading(false);
    }
  };
  const onCoverFile = async (e) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const url = await uploadImage(file, "tournament");
    if (url) {
      patch({ image: url });
      toast.success("Đã tải ảnh lên. Bấm lưu để áp dụng.");
    }
    input.value = "";
  };

  /* ── Soạn nội dung ── */
  const quillModules = useMemo(() => {
    const insertImage = (target) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.onchange = async () => {
        const url = await uploadImage(input.files?.[0]);
        const quill = target.current?.getEditor?.();
        if (!url || !quill) return;
        const range = quill.getSelection(true) || { index: quill.getLength(), length: 0 };
        quill.insertEmbed(range.index, "image", url, "user");
        quill.setSelection(range.index + 1, 0);
        toast.success("Đã chèn ảnh");
      };
      input.click();
    };
    const make = (target) => ({
      toolbar: {
        container: [
          [{ header: [1, 2, 3, false] }],
          ["bold", "italic", "underline", "strike"],
          [{ color: [] }, { background: [] }],
          [{ list: "ordered" }, { list: "bullet" }],
          [{ align: [] }, { indent: "-1" }, { indent: "+1" }],
          ["link", "blockquote", "code-block", "image"],
          ["clean"],
        ],
        handlers: { image: () => insertImage(target) },
      },
      clipboard: { matchVisual: false },
    });
    return { contact: make(contactQuillRef), content: make(contentQuillRef) };
  }, []);
  const editor = (key, label, target, modules, placeholder) => (
    <div>
      <span className="tf-legend">{label}</span>
      <div className="tf-editor">
        <ReactQuill
          ref={target}
          theme="snow"
          value={form[key]}
          onChange={(html, _delta, source) => {
            patch({ [key]: html });
            // Bộ soạn thảo tự chuẩn hoá nội dung lúc mở trang: không tính là người dùng đã sửa
            if (source !== "user") setBase((b) => JSON.stringify({ ...JSON.parse(b), [key]: html }));
          }}
          modules={modules}
          formats={QUILL_FORMATS}
          placeholder={placeholder}
        />
      </div>
    </div>
  );

  /* ── Lưu ── */
  const submit = async (e) => {
    e.preventDefault();
    const wrong = validateForm(form, { isNew: !isEdit });
    setProblem(wrong);
    if (wrong) {
      toast.error(wrong.message);
      scrollToPart(wrong.section);
      return;
    }
    try {
      if (isEdit) {
        await updateTour({ id, body: payload }).unwrap();
        toast.success("Đã lưu thay đổi");
      } else {
        await createTour(payload).unwrap();
        toast.success("Đã tạo giải");
      }
      navigate("/admin/tournaments");
    } catch (err) {
      toast.error(errorText(err, "Chưa lưu được giải. Kiểm tra kết nối rồi thử lại."));
    }
  };

  /* ── Vẽ ── */
  const err = (field) => (problem?.field === field ? problem.message : "");
  const help = (field, text) => ({ error: Boolean(err(field)), helperText: err(field) || text });
  const text = (name, label, helper, more = {}) => (
    <TextField
      fullWidth
      name={name}
      label={label}
      value={form[name]}
      onChange={onChange}
      {...help(name, helper)}
      {...more}
    />
  );
  const number = (name, label, helper) =>
    text(name, label, helper, { type: "number", inputProps: { min: 0, step: "any" } });
  const dateTime = (name, label) => (
    <DateTimePicker
      label={label}
      inputFormat={DMYHMS}
      mask="__/__/____ __:__:__"
      ampm={false}
      value={isValidYmdHms(form[name]) ? dayjs(form[name], YMDHMS, true) : null}
      onChange={(val) =>
        patch({ [name]: val && dayjs(val).isValid() ? dayjs(val).format(YMDHMS) : "" })
      }
      renderInput={(params) => (
        <TextField
          {...params}
          fullWidth
          error={Boolean(params.error || err(name))}
          helperText={err(name) || undefined}
        />
      )}
      minutesStep={1}
      secondsStep={1}
    />
  );

  const isDouble = form.eventType === "double";
  const isMinigame = form.kind === "minigame";
  const autoCode = autoGenerateTournamentCodeFromName(form.name);
  const [ageMin, ageMax] = ageRangeOf(form);
  const baseYear = isValidYmdHms(form.startDT)
    ? dayjs(form.startDT, YMDHMS, true).year()
    : dayjs().year();
  const warnings = timeWarnings(form);
  const hadBank = Boolean(tour?.bankAccountNumber) && tour?.isFreeRegistration !== true;
  const noun = isMinigame ? "minigame" : "giải";
  let codeHelp = "Để trống thì hệ thống tự đặt theo tên giải.";
  if (form.code) codeHelp = `Đường dẫn giải: ${SITE}${form.code.trim()}`;
  else if (isEdit) codeHelp = "Để trống thì giữ mã đang dùng.";
  else if (autoCode) codeHelp = `Để trống thì tự đặt theo tên giải, ví dụ ${autoCode}.`;

  let status = isEdit
    ? "Chưa có thay đổi nào."
    : `Điền xong thì bấm "Tạo ${noun}". Chưa có gì được lưu.`;
  if (problem) status = problem.message;
  else if (dirty)
    status = (
      <>
        <strong>Chưa lưu.</strong> {isEdit ? "Đã sửa" : "Đã điền"}:{" "}
        {changed.map((k) => sectionOf(k).label.toLowerCase()).join(", ")}.
      </>
    );

  const saveBar = (
    <div className="tf-save" data-dirty={dirty || undefined}>
      <p data-tone={problem ? "bad" : undefined} role="status">
        {status}
      </p>
      <div className="kit-row">
        <Button
          variant="outlined"
          color="inherit"
          disabled={uploading || saving}
          onClick={() =>
            goAway(() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/admin/tournaments")))
          }
        >
          Huỷ
        </Button>
        <Button type="submit" variant="contained" disabled={uploading || saving}>
          {saving ? "Đang lưu…" : isEdit ? "Lưu thay đổi" : `Tạo ${noun}`}
        </Button>
      </div>
    </div>
  );

  const body = (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <form className="tf-layout" onSubmit={submit} noValidate aria-busy={uploading || saving}>
        <nav className="tf-nav" ref={navRef} aria-label="Các mục của biểu mẫu">
          {FORM_SECTIONS.map((s) => (
            <button
              type="button"
              key={s.key}
              aria-current={s.key === active ? "true" : undefined}
              onClick={() => scrollToPart(s.key)}
            >
              <Icon>{s.icon}</Icon>
              {s.label}
              {problem?.section === s.key ? (
                <em data-tone="bad" title="Có chỗ cần sửa" />
              ) : changed.includes(s.key) ? (
                <em title="Có thay đổi chưa lưu" />
              ) : null}
            </button>
          ))}
        </nav>

        <div className="tf-main">
          <Part name="chinh" desc="Phần người chơi thấy đầu tiên ở trang giải. Môn thi: Pickleball.">
            <Choice
              name="kind"
              label="Loại sự kiện"
              value={form.kind}
              onChange={(kind) => patch({ kind })}
              options={[
                { value: "tournament", label: "Giải đấu", hint: "Hiện ở danh sách giải, có thể tính điểm trình." },
                {
                  value: "minigame",
                  label: "Minigame",
                  hint: "Giải nhỏ, nằm ở mục Minigame riêng, mặc định không tính điểm trình.",
                },
              ]}
            />
            {isMinigame ? (
              <Alert severity="info">
                Minigame nằm riêng ở mục Minigame trong tab Giải đấu của app, luôn xếp sau các giải đấu ở
                &quot;Giải nổi bật&quot; và có nhãn Minigame. Các giai đoạn tạo sau này mặc định không tính
                điểm trình, vẫn bật lại được ở từng giai đoạn.
              </Alert>
            ) : null}
            <div className="tf-fields">
              {text("name", "Tên giải", "", { required: true })}
              {text("code", "Mã giải", codeHelp, {
                inputProps: { maxLength: 32, style: { textTransform: "uppercase" } },
              })}
              <div className="tf-wide">
                {text(
                  "location",
                  "Địa điểm",
                  hasMap ? (
                    <a
                      className="tf-link"
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lon}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={tour?.locationGeo?.displayName || tour?.location || undefined}
                    >
                      Xem trên bản đồ
                    </a>
                  ) : (
                    "Ghi tên sân và địa chỉ để người chơi tìm đường."
                  ),
                  { required: true }
                )}
              </div>
            </div>
            <div>
              <span className="tf-legend">
                Ảnh đại diện{isEdit ? null : <span className="manitory"> *</span>}
              </span>
              <div className="tf-cover">
                <Cover src={form.image} />
                <div>
                  <div className="kit-row">
                    <Button
                      variant="outlined"
                      color="inherit"
                      startIcon={<Icon>upload</Icon>}
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                    >
                      {uploading ? "Đang tải lên…" : form.image ? "Thay ảnh" : "Chọn ảnh từ máy"}
                    </Button>
                    {form.image ? (
                      <Button
                        variant="text"
                        color="error"
                        onClick={() => patch({ image: "" })}
                        disabled={uploading}
                      >
                        Bỏ ảnh
                      </Button>
                    ) : null}
                  </div>
                  <input ref={fileInputRef} type="file" accept="image/*" onChange={onCoverFile} hidden />
                  {text("image", "Hoặc dán đường dẫn ảnh", "Ảnh PNG, JPG hoặc WebP, tối đa 10 MB.")}
                </div>
              </div>
            </div>
          </Part>

          <Part name="thethuc" desc="Nên chốt trước khi mở đăng ký.">
            <Choice
              name="eventType"
              label="Nội dung thi đấu"
              value={form.eventType}
              onChange={(eventType) => patch({ eventType })}
              options={[
                { value: "double", label: "Đôi", hint: "Mỗi đăng ký là một cặp hai người." },
                { value: "single", label: "Đơn", hint: "Mỗi đăng ký là một người." },
              ]}
            />
            <Choice
              name="tournamentMode"
              label="Kiểu giải"
              value={form.tournamentMode}
              onChange={(tournamentMode) => patch({ tournamentMode })}
              options={[
                { value: "standard", label: "Thông thường", hint: "Từng cặp hoặc từng người đấu với nhau." },
                { value: "team", label: "Đồng đội", hint: "Hai phe, mỗi phe có đội trưởng quản lý danh sách." },
                {
                  value: "mlp",
                  label: "MLP",
                  hint: "Đội gặp đội, mỗi lượt nhiều trận nhỏ và trận quyết định DreamBreaker. Cài đặt chi tiết ở trang Quản lý giải.",
                },
              ]}
            />
            {form.tournamentMode === "team" ? (
              <div className="tf-group">
                <h6>Hai phe đấu</h6>
                <div className="tf-fields">
                  {form.teamFactions.map((faction, index) => (
                    <div className="kit-stack" key={faction._id || `phe-${index}`}>
                      <TextField
                        label={`Tên phe ${index + 1}`}
                        value={faction.name}
                        onChange={(e) => updateFaction(index, { name: e.target.value })}
                        fullWidth
                      />
                      <Autocomplete
                        options={captainChoices}
                        value={faction.captainUser || null}
                        loading={searchingCaptains}
                        loadingText="Đang tìm…"
                        noOptionsText="Gõ ít nhất 2 ký tự để tìm"
                        onChange={(_, value) => updateFaction(index, { captainUser: value || null })}
                        onInputChange={(_, value, reason) => {
                          if (reason === "input") searchCaptain(value);
                        }}
                        getOptionLabel={captainOptionLabel}
                        isOptionEqualToValue={(a, b) => userOptionId(a) === userOptionId(b)}
                        filterOptions={(options) => options}
                        renderInput={(params) => (
                          <TextField
                            {...params}
                            label={`Đội trưởng phe ${index + 1}`}
                            placeholder="Tên, biệt danh hoặc số điện thoại"
                          />
                        )}
                      />
                    </div>
                  ))}
                </div>
                {err("teamFactions") ? <p className="tf-err">{err("teamFactions")}</p> : null}
              </div>
            ) : null}
            {isDouble ? (
              <SwitchRow
                label="Ghép trình A và B bằng bốc thăm"
                hint="Nhập hai danh sách A và B, sau đó bốc thăm ghép mỗi người A với một người B."
                checked={form.abPairDraw}
                onChange={(abPairDraw) => patch({ abPairDraw })}
              />
            ) : null}
            <Autocomplete
              multiple
              options={courtClusters}
              noOptionsText="Không có cụm sân nào"
              value={courtClusters.filter((cluster) =>
                (form.allowedCourtClusterIds || []).some((x) => toEntityId(cluster) === String(x || ""))
              )}
              onChange={(_, value) =>
                patch({ allowedCourtClusterIds: (value || []).map(toEntityId).filter(Boolean) })
              }
              getOptionLabel={(o) => [o?.name, o?.venueName].filter(Boolean).join(", ")}
              isOptionEqualToValue={(a, b) => toEntityId(a) === toEntityId(b)}
              renderOption={(props, o) => (
                <li {...props} key={toEntityId(o)}>
                  {[o?.name, o?.venueName].filter(Boolean).join(", ")}
                </li>
              )}
              renderTags={(value, getTagProps) =>
                value.map((o, index) => (
                  <Chip
                    {...getTagProps({ index })}
                    key={toEntityId(o) || index}
                    label={o?.name || o?.venueName || "Cụm sân"}
                    size="small"
                  />
                ))
              }
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Cụm sân được dùng"
                  helperText="Trận của giải chỉ được gán lên sân thuộc các cụm đã chọn ở đây."
                />
              )}
            />
          </Part>

          <Part name="thoigian" desc="Nhập theo thứ tự ngày/tháng/năm giờ:phút:giây.">
            <div className="tf-fields">
              {dateTime("regOpenDT", "Mở đăng ký")}
              {dateTime("registrationDeadlineDT", "Hạn chót đăng ký")}
              {dateTime("startDT", "Bắt đầu thi đấu")}
              {dateTime("endDT", "Kết thúc giải")}
            </div>
            {warnings.length ? (
              <Alert severity="warning">
                {warnings.map((w) => (
                  <div key={w}>{w}</div>
                ))}
              </Alert>
            ) : null}
          </Part>

          <Part name="dangky" desc="Số lượng nhận, ai được đăng ký và tài khoản nhận lệ phí.">
            <div className="tf-fields">
              {number(
                "maxPairs",
                isDouble ? "Số cặp tối đa" : "Số người tối đa",
                "Để 0 là không giới hạn. Đủ số thì người đăng ký sau vào danh sách chờ."
              )}
            </div>
            <div>
              <SwitchRow
                label="Chỉ nhận người đã xác thực số điện thoại"
                hint="Người bấm đăng ký phải xác thực số qua Zalo. Hai vận động viên trong cặp thì không bắt buộc."
                checked={form.requireVerifiedPhoneToRegister}
                onChange={(v) => patch({ requireVerifiedPhoneToRegister: v })}
              />
              <SwitchRow
                label="Thu lệ phí đăng ký"
                hint={
                  form.isFreeRegistration
                    ? "Đang tắt: giải miễn phí, mọi đăng ký được đánh dấu đã thanh toán."
                    : "Đang bật: người đăng ký thấy mã QR chuyển khoản tới tài khoản bên dưới."
                }
                checked={!form.isFreeRegistration}
                onChange={(v) => {
                  patch({ isFreeRegistration: !v });
                  if (!v) setProblem((p) => (p?.section === "dangky" ? null : p));
                }}
              />
            </div>
            {form.isFreeRegistration && hadBank ? (
              <Alert severity="warning">
                Khi lưu, tài khoản nhận tiền và mức lệ phí đang có của giải sẽ bị xoá.
              </Alert>
            ) : null}
            {form.isFreeRegistration ? null : (
              <div className="tf-group">
                <h6>Tài khoản nhận tiền</h6>
                <div className="tf-fields">
                  <Autocomplete
                    className="tf-wide"
                    options={BANKS_INDEX}
                    noOptionsText="Không có ngân hàng nào khớp"
                    value={BANKS_INDEX.find((o) => o.value === form.bankShortName) || null}
                    onChange={(_, val) => patch({ bankShortName: val?.value || "" })}
                    getOptionLabel={(o) => o?.label || o?.value || ""}
                    filterOptions={filterBankOptions}
                    isOptionEqualToValue={(o, v) => o.value === v.value}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        fullWidth
                        required
                        label="Ngân hàng"
                        {...help("bankShortName", "Gõ tên hoặc mã viết tắt để tìm, ví dụ VCB, TCB.")}
                      />
                    )}
                  />
                  {text("bankAccountNumber", "Số tài khoản", "Chỉ nhập chữ số.", {
                    required: true,
                    onChange: (e) => patch({ bankAccountNumber: onlyDigits(e.target.value) }),
                    inputProps: { inputMode: "numeric", pattern: "[0-9]*", maxLength: 32 },
                  })}
                  {text("bankAccountName", "Tên chủ tài khoản", "Có dấu hoặc không dấu đều được.", {
                    required: true,
                    onBlur: (e) =>
                      patch({ bankAccountName: (e.target.value || "").replace(/\s+/g, " ").trim() }),
                    inputProps: { maxLength: 64 },
                  })}
                  {text("registrationFee", "Lệ phí mỗi đăng ký", "", {
                    value: formatMoney(form.registrationFee),
                    onChange: (e) => patch({ registrationFee: onlyDigits(e.target.value) }),
                    inputProps: { inputMode: "numeric" },
                    InputProps: { endAdornment: <InputAdornment position="end">đồng</InputAdornment> },
                  })}
                </div>
              </div>
            )}
          </Part>

          <Part name="dieukien" desc="Người không đạt điều kiện sẽ không đăng ký được.">
            <div>
              <SwitchRow
                label="Yêu cầu xác minh danh tính (KYC)"
                hint="Vận động viên phải được duyệt căn cước công dân trước khi đăng ký."
                checked={form.requireKyc}
                onChange={(requireKyc) => patch({ requireKyc })}
              />
              <SwitchRow
                label="Giới hạn độ tuổi"
                hint={
                  form.ageRestricted
                    ? `Nhận từ ${ageMin} đến ${ageMax} tuổi, tức sinh từ năm ${baseYear - ageMax} đến ${baseYear - ageMin}.`
                    : "Đang tắt: nhận mọi độ tuổi."
                }
                checked={form.ageRestricted}
                onChange={(v) => patch({ ageRestricted: v, ...(v ? { ageMin: 0, ageMax: 100 } : {}) })}
              />
              {form.ageRestricted ? (
                <div className="tf-age">
                  <Slider
                    value={[ageMin, ageMax]}
                    onChange={(_, v) => patch({ ageMin: v[0], ageMax: v[1] })}
                    min={0}
                    max={100}
                    step={1}
                    disableSwap
                    valueLabelDisplay="auto"
                    valueLabelFormat={(v) => `${v} tuổi`}
                    getAriaLabel={(i) => (i ? "Tuổi lớn nhất" : "Tuổi nhỏ nhất")}
                  />
                </div>
              ) : null}
            </div>
            <div className="tf-group">
              <h6>Giới hạn điểm trình</h6>
              <div className="tf-fields">
                {number("singleCap", "Điểm tối đa mỗi người", "Để 0 là không giới hạn.")}
                {number("scoreCap", "Tổng điểm tối đa của một đôi", "Để 0 là không giới hạn.")}
                {number(
                  "scoreGap",
                  "Chênh lệch tối đa",
                  "Đôi được vượt tổng điểm tối đa thêm chừng này. Khi đăng ký tự động, đây là mức chênh điểm cho phép giữa hai người."
                )}
              </div>
              <SwitchRow
                label="Vẫn cho đăng ký khi vượt điểm trần"
                hint="Bật thì các mức điểm tối đa ở trên chỉ để tham khảo, không chặn đăng ký."
                checked={form.allowExceedMaxRating}
                onChange={(allowExceedMaxRating) => patch({ allowExceedMaxRating })}
              />
            </div>
            <div className="tf-group">
              <Choice
                name="scoringScopeType"
                label="Phạm vi giải"
                value={form.scoringScopeType}
                onChange={(v) =>
                  patch({
                    scoringScopeType: v,
                    scoringProvinces: v === "national" ? [] : form.scoringProvinces,
                  })
                }
                options={[
                  { value: "national", label: "Toàn quốc", hint: "Không giới hạn tỉnh, thành." },
                  {
                    value: "provinces",
                    label: "Theo tỉnh, thành",
                    hint: "Chỉ người thuộc các tỉnh đã chọn mới đủ điều kiện và được tính điểm.",
                  },
                ]}
              />
              {form.scoringScopeType === "provinces" ? (
                <Autocomplete
                  multiple
                  disableCloseOnSelect
                  limitTags={6}
                  options={VN_PROVINCES}
                  noOptionsText="Không có tỉnh, thành nào khớp"
                  value={form.scoringProvinces}
                  onChange={(_, list) => patch({ scoringProvinces: list || [] })}
                  renderTags={(value, getTagProps) =>
                    value.map((option, index) => (
                      <Chip variant="outlined" label={option} {...getTagProps({ index })} key={option} />
                    ))
                  }
                  renderInput={(params) => (
                    <TextField {...params} fullWidth label="Các tỉnh, thành được tham gia" {...help("scoringProvinces")} />
                  )}
                />
              ) : null}
            </div>
          </Part>

          <Part name="noidung" desc="Hiện ở trang giải trên app và web.">
            {editor(
              "contentHtml",
              "Nội dung giải",
              contentQuillRef,
              quillModules.content,
              "Thể lệ, cơ cấu giải thưởng, lưu ý cho vận động viên…"
            )}
            {editor(
              "contactHtml",
              "Thông tin liên hệ",
              contactQuillRef,
              quillModules.contact,
              "Người phụ trách, số điện thoại, giờ trả lời…"
            )}
            {text("zaloGroupUrl", "Đường dẫn nhóm Zalo", "Có đường dẫn thì trang giải hiện nút vào nhóm Zalo.", {
              placeholder: "https://zalo.me/g/...",
            })}
            <div className="tf-group">
              <div>
                <span className="tf-legend" style={{ marginBottom: 2 }}>
                  Album ảnh
                </span>
                <span className="kit-sub">
                  Dán đường dẫn thư mục Google Drive đã chia sẻ cho &quot;Bất kỳ ai có đường liên kết&quot;.
                  Mỗi thư mục con thành một phần riêng trong album.
                </span>
              </div>
              {(form.photoAlbums || []).map((album, idx) => {
                const set = (next) =>
                  patch({
                    photoAlbums: form.photoAlbums.map((a, i) => (i === idx ? { ...a, ...next } : a)),
                  });
                const wrong = Boolean(album.url) && !DRIVE_FOLDER.test(album.url);
                return (
                  // eslint-disable-next-line react/no-array-index-key
                  <div className="tf-album" key={idx}>
                    <TextField
                      label="Tên album"
                      placeholder="Ảnh ngày 1"
                      value={album.title}
                      onChange={(e) => set({ title: e.target.value })}
                    />
                    <TextField
                      fullWidth
                      label="Đường dẫn thư mục"
                      placeholder="https://drive.google.com/drive/folders/..."
                      value={album.url}
                      onChange={(e) => set({ url: e.target.value })}
                      error={wrong}
                      helperText={wrong ? "Đây không giống đường dẫn thư mục Google Drive." : undefined}
                    />
                    <button
                      type="button"
                      className="kit-icon"
                      aria-label={`Bỏ album ${album.title || idx + 1}`}
                      title="Bỏ album"
                      onClick={() => patch({ photoAlbums: form.photoAlbums.filter((_, i) => i !== idx) })}
                    >
                      <Icon>delete_outline</Icon>
                    </button>
                  </div>
                );
              })}
              <div>
                <Button
                  variant="outlined"
                  color="inherit"
                  startIcon={<Icon>add</Icon>}
                  onClick={() => patch({ photoAlbums: [...(form.photoAlbums || []), { title: "", url: "" }] })}
                >
                  Thêm album
                </Button>
              </div>
            </div>
          </Part>

          <Part name="tinhdiem">
            <div>
              <SwitchRow
                label="Tính điểm trình cho giải này"
                hint="Tắt thì kết quả không cộng hay trừ điểm trình của ai. Từng giai đoạn vẫn chỉnh riêng được và được ưu tiên hơn."
                checked={!form.noRankDelta}
                onChange={(v) => patch({ noRankDelta: !v })}
              />
              <SwitchRow
                label="Vòng bảng: bằng điểm thì bốc thăm phân hạng"
                hint="Tắt thì hệ thống xét hệ số để phân hạng các đội bằng điểm."
                checked={form.tiebreakByDraw}
                onChange={(tiebreakByDraw) => patch({ tiebreakByDraw })}
              />
            </div>
          </Part>

          <Part name="nangcao">
            <Choice
              name="nameDisplayMode"
              label="Hiện tên vận động viên"
              value={form.nameDisplayMode}
              onChange={(nameDisplayMode) => patch({ nameDisplayMode })}
              options={[
                { value: "nickname", label: "Biệt danh", hint: "Tên người chơi tự đặt trên PickleTour." },
                { value: "fullName", label: "Họ và tên", hint: "Hợp với giải nội bộ, giải cơ quan." },
              ]}
            />
            <EventSlugField
              value={form.eventSlug || ""}
              tournamentId={isEdit ? id : ""}
              onChange={(eventSlug) => patch({ eventSlug })}
            />
            <div>
              <SwitchRow
                label="Giải thử, ẩn với mọi người"
                hint="Chỉ quản trị và ban tổ chức thấy giải này."
                checked={form.isTest}
                onChange={(isTest) => patch({ isTest })}
              />
            </div>
            <Fold title="Dành cho kỹ thuật">
              <div className="tf-fields">
                {number("groupId", "Số nhóm nội bộ", "Dùng để lọc giải qua hệ thống. Để 0 nếu không được yêu cầu.")}
              </div>
            </Fold>
          </Part>
          {saveBar}
        </div>
      </form>
    </LocalizationProvider>
  );

  let content = body;
  if (loading) content = <FormSkeleton />;
  else if (isEdit && !tour)
    content = (
      <div className="kit-stack">
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={refetch}>
              Tải lại
            </Button>
          }
        >
          {loadError?.status === 404
            ? "Không tìm thấy giải này. Giải có thể đã bị xoá hoặc đường dẫn bị sai."
            : `Chưa tải được thông tin giải. ${errorText(loadError, "")}`}
        </Alert>
      </div>
    );

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        title={isEdit ? tour?.name : undefined}
        desc={
          isEdit ? (
            <>
              Sửa thông tin giải. Thay đổi chỉ có hiệu lực khi bấm lưu.{" "}
              {tour?.isTest ? <Tag tone="warn">Giải thử, đang ẩn</Tag> : null}
            </>
          ) : (
            "Điền thông tin chính trước. Các mục khác sửa lại được sau khi tạo."
          )
        }
        actions={
          isEdit ? (
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>smart_toy</Icon>}
              onClick={() =>
                goAway(() => navigate(`/admin/ai-registration-import?t=${encodeURIComponent(id)}`))
              }
            >
              Nhập đăng ký bằng AI
            </Button>
          ) : null
        }
      />
      {isEdit ? <TournamentTabs id={id} active="edit" guard={dirty ? leaveOk : undefined} /> : null}
      {content}
      <Footer />
    </DashboardLayout>
  );
}
