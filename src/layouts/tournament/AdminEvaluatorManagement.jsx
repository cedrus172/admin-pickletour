/* eslint-disable react/prop-types */
// Người chấm trình: ai được chấm điểm trình, ở những tỉnh nào, môn nào.
import { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";

import { Alert, Autocomplete, Button, Pagination, Skeleton, TextField } from "dreamspos/ui";
import {
  Empty,
  FilterBar,
  MoreMenu,
  PageTop,
  Pick,
  SearchBox,
  Section,
  confirmDialog,
  fmtDate,
  fmtNumber,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetEvaluatorsQuery,
  useUpdateEvaluatorScopesMutation,
  usePromoteToEvaluatorMutation,
  useDemoteEvaluatorMutation,
  useUpdateUserInfoMutation,
  useGetUsersQuery,
} from "slices/adminApiSlice";
import { Choice, FormDialog, errorText, useSave } from "./liveParts";

// Tên tỉnh gửi đi phải trùng với tên đang lưu trong hồ sơ người dùng
const PROVINCES = [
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

const SPORTS = ["pickleball"];
const SPORT_LABEL = { pickleball: "Pickleball" };
const sportName = (s) => SPORT_LABEL[s] || s;

function useDebounced(value, delay) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

function ScopeFields({ provinces, sports, onChange }) {
  return (
    <>
      <Autocomplete
        multiple
        disableCloseOnSelect
        options={PROVINCES}
        value={provinces}
        onChange={(_e, v) => onChange({ provinces: v })}
        noOptionsText="Không có tỉnh phù hợp"
        renderInput={(params) => (
          <TextField
            {...params}
            size="small"
            label="Tỉnh được chấm"
            placeholder={provinces.length ? "" : "Nhập tên tỉnh"}
          />
        )}
      />
      <Autocomplete
        multiple
        disableCloseOnSelect
        options={SPORTS}
        value={sports}
        onChange={(_e, v) => onChange({ sports: v })}
        getOptionLabel={sportName}
        noOptionsText="Không còn môn nào"
        renderInput={(params) => <TextField {...params} size="small" label="Môn" />}
      />
    </>
  );
}

function ScopeDialog({ user, onSave, onClose }) {
  const [form, setForm] = useState({
    provinces: user.gradingScopes?.provinces || [],
    sports: user.gradingScopes?.sports || [],
  });
  const { busy, error, save } = useSave(onSave, onClose);
  return (
    <FormDialog
      title={`Phạm vi chấm của ${user.name}`}
      submitText="Lưu phạm vi"
      onClose={onClose}
      onSubmit={() => save(form)}
      busy={busy}
      error={error}
    >
      <ScopeFields
        provinces={form.provinces}
        sports={form.sports}
        onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
      />
    </FormDialog>
  );
}

function InfoDialog({ user, onSave, onClose }) {
  const [form, setForm] = useState({
    name: user.name,
    phone: user.phone,
    email: user.email,
    province: user.province,
  });
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const { busy, error, save } = useSave(onSave, onClose);
  return (
    <FormDialog
      title={`Sửa thông tin của ${user.name}`}
      submitText="Lưu thông tin"
      onClose={onClose}
      onSubmit={() => save(form)}
      busy={busy}
      error={error}
    >
      <TextField
        size="small"
        fullWidth
        label="Họ và tên"
        value={form.name || ""}
        onChange={(e) => set("name")(e.target.value)}
      />
      <TextField
        size="small"
        fullWidth
        type="tel"
        label="Số điện thoại"
        value={form.phone || ""}
        onChange={(e) => set("phone")(e.target.value)}
      />
      <TextField
        size="small"
        fullWidth
        type="email"
        label="Email"
        value={form.email || ""}
        onChange={(e) => set("email")(e.target.value)}
      />
      <Choice
        label="Tỉnh nơi ở"
        value={form.province || ""}
        onChange={set("province")}
        options={[
          { value: "", label: "Chưa chọn" },
          ...PROVINCES.map((p) => ({ value: p, label: p })),
        ]}
      />
    </FormDialog>
  );
}

function AddDialog({ onSave, onClose }) {
  const [user, setUser] = useState(null);
  const [text, setText] = useState("");
  const [form, setForm] = useState({ provinces: [], sports: ["pickleball"] });
  const keyword = useDebounced(text.trim(), 350);
  const { data, isFetching, error: listError } = useGetUsersQuery({ page: 1, keyword, role: "" });
  const { busy, error, setError, save } = useSave(onSave, onClose);
  const submit = () => {
    if (!user) return setError("Chưa chọn người dùng.");
    if (!form.provinces.length) return setError("Chọn ít nhất một tỉnh được chấm.");
    return save({ idOrEmail: user._id, ...form });
  };
  return (
    <FormDialog
      title="Thêm người chấm trình"
      submitText="Thêm người chấm"
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={error || (listError ? errorText(listError, "Chưa tìm được người dùng.") : "")}
    >
      <Autocomplete
        options={data?.users || []}
        value={user}
        onChange={(_e, v) => {
          setError("");
          setUser(v);
        }}
        onInputChange={(_e, v, reason) => setText(reason === "input" ? v : "")}
        filterOptions={(x) => x}
        loading={isFetching}
        loadingText="Đang tìm"
        noOptionsText="Không có người dùng phù hợp"
        getOptionLabel={(u) => (u ? [u.name, u.nickname].filter(Boolean).join(" · ") : "")}
        isOptionEqualToValue={(a, b) => a?._id === b?._id}
        renderOption={(props, u) => (
          <li {...props} key={u._id}>
            <span>
              <strong>{u.name}</strong>
              <span className="al-opt">
                {[u.nickname, u.email, u.phone].filter(Boolean).join(" · ")}
              </span>
            </span>
          </li>
        )}
        renderInput={(params) => (
          <TextField
            {...params}
            size="small"
            label="Người dùng"
            placeholder="Tìm theo tên hoặc email"
          />
        )}
      />
      <ScopeFields
        provinces={form.provinces}
        sports={form.sports}
        onChange={(patch) => {
          setError("");
          setForm((f) => ({ ...f, ...patch }));
        }}
      />
    </FormDialog>
  );
}

function Provinces({ items = [] }) {
  if (!items.length) return <span className="kit-sub">Chưa chọn tỉnh nào</span>;
  const rest = items.length - 3;
  return (
    <span title={items.join(", ")}>
      {items.slice(0, 3).join(", ")}
      {rest > 0 ? <span className="kit-sub"> và {rest} tỉnh khác</span> : null}
    </span>
  );
}

export default function AdminEvaluatorManagement() {
  const [page, setPage] = useState(1);
  const [text, setText] = useState("");
  const keyword = useDebounced(text.trim(), 450);
  const [province, setProvince] = useState("");
  const [sport, setSport] = useState("");
  const [dialog, setDialog] = useState(null); // { type: "add" | "scope" | "info", user }

  const { data, isLoading, isFetching, error, refetch } = useGetEvaluatorsQuery({
    page,
    keyword,
    province: province || undefined,
    sport: sport || undefined,
  });
  const [updateScopes] = useUpdateEvaluatorScopesMutation();
  const [promote] = usePromoteToEvaluatorMutation();
  const [demote] = useDemoteEvaluatorMutation();
  const [updateInfo] = useUpdateUserInfoMutation();

  const users = data?.users || [];
  const total = data?.total || 0;
  const pages = data?.pageSize ? Math.ceil(total / data.pageSize) : 0;
  const filtering = Boolean(text || province || sport);
  const filter = (set) => (v) => {
    set(v);
    setPage(1);
  };
  const done = (text) => {
    toast.success(text);
    refetch();
  };

  const turnOff = async (u) => {
    const ok = await confirmDialog({
      title: `Tắt quyền chấm của ${u.name}?`,
      text: "Người này trở về người dùng thường và không chấm trình được nữa. Có thể thêm lại sau.",
      confirm: "Tắt quyền chấm",
      danger: true,
    });
    if (!ok) return;
    try {
      await demote({ id: u._id, body: { toRole: "user" } }).unwrap();
      done("Đã tắt quyền chấm");
    } catch (e) {
      toast.error(errorText(e, "Chưa tắt được quyền chấm"));
    }
  };

  let body;
  if (error) {
    body = (
      <div className="kit-card-body">
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={refetch}>
              Tải lại
            </Button>
          }
        >
          Chưa tải được danh sách người chấm trình. {errorText(error, "")}
        </Alert>
      </div>
    );
  } else if (isLoading) {
    body = (
      <div className="kit-card-body" aria-busy="true">
        <Skeleton height={48} />
        <Skeleton height={48} />
        <Skeleton height={48} />
      </div>
    );
  } else if (!users.length) {
    body = filtering ? (
      <Empty
        icon="search_off"
        title="Không có người chấm phù hợp"
        text="Thử từ khoá hoặc bộ lọc khác."
      />
    ) : (
      <Empty
        icon="how_to_reg"
        title="Chưa có người chấm trình"
        text="Bấm Thêm người chấm, chọn một tài khoản và các tỉnh người đó được chấm."
      />
    );
  } else {
    body = (
      <table className="kit-table" aria-busy={isFetching}>
        <thead>
          <tr>
            <th>Người chấm</th>
            <th>Tỉnh được chấm</th>
            <th>Môn</th>
            <th>Cập nhật</th>
            <th aria-label="Thao tác" />
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u._id}>
              <td style={{ minWidth: 200 }}>
                <strong>{u.name || u.nickname || "Chưa có tên"}</strong>
                <div className="kit-sub">
                  {[u.nickname, u.email].filter(Boolean).join(" · ") || "Chưa có email"}
                </div>
              </td>
              <td style={{ minWidth: 180 }}>
                <Provinces items={u.gradingScopes?.provinces} />
              </td>
              <td>{(u.gradingScopes?.sports || []).map(sportName).join(", ") || "Chưa chọn"}</td>
              <td className="kit-num">{fmtDate(u.updatedAt)}</td>
              <td className="kit-end">
                <div className="kit-row" style={{ flexWrap: "nowrap", justifyContent: "flex-end" }}>
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    onClick={() => setDialog({ type: "scope", user: u })}
                  >
                    Sửa phạm vi
                  </Button>
                  <MoreMenu
                    items={[
                      {
                        label: "Sửa thông tin",
                        icon: "edit",
                        onClick: () => setDialog({ type: "info", user: u }),
                      },
                      "-",
                      {
                        label: "Tắt quyền chấm",
                        icon: "person_off",
                        danger: true,
                        onClick: () => turnOff(u),
                      },
                    ]}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Những người được chấm điểm trình cho vận động viên, theo từng tỉnh và từng môn."
        actions={
          <Button
            variant="contained"
            startIcon={<Icon>person_add</Icon>}
            onClick={() => setDialog({ type: "add" })}
          >
            Thêm người chấm
          </Button>
        }
      />
      <div className="kit-stack">
        <FilterBar
          onClear={
            filtering
              ? () => {
                  setText("");
                  setProvince("");
                  setSport("");
                  setPage(1);
                }
              : undefined
          }
        >
          <SearchBox
            value={text}
            onChange={filter(setText)}
            placeholder="Tìm theo tên hoặc email"
          />
          <Pick
            label="Tỉnh"
            value={province}
            onChange={filter(setProvince)}
            options={[
              { value: "", label: "Tất cả" },
              ...PROVINCES.map((p) => ({ value: p, label: p })),
            ]}
          />
          <Pick
            label="Môn"
            value={sport}
            onChange={filter(setSport)}
            options={[
              { value: "", label: "Tất cả" },
              ...SPORTS.map((s) => ({ value: s, label: sportName(s) })),
            ]}
          />
        </FilterBar>
        <Section flush title={total ? `${fmtNumber(total)} người chấm trình` : "Người chấm trình"}>
          {body}
          {pages > 1 ? (
            <div className="kit-pager">
              <span>
                Trang {page} trên {pages}
              </span>
              <Pagination page={page} count={pages} onChange={(_e, v) => setPage(v)} />
            </div>
          ) : null}
        </Section>
      </div>
      <Footer />

      {dialog?.type === "add" ? (
        <AddDialog
          onClose={() => setDialog(null)}
          onSave={async (b) => {
            await promote(b).unwrap();
            done("Đã thêm người chấm trình");
          }}
        />
      ) : null}
      {dialog?.type === "scope" ? (
        <ScopeDialog
          user={dialog.user}
          onClose={() => setDialog(null)}
          onSave={async (b) => {
            await updateScopes({ id: dialog.user._id, body: b }).unwrap();
            done("Đã lưu phạm vi chấm");
          }}
        />
      ) : null}
      {dialog?.type === "info" ? (
        <InfoDialog
          user={dialog.user}
          onClose={() => setDialog(null)}
          onSave={async (b) => {
            await updateInfo({ id: dialog.user._id, body: b }).unwrap();
            done("Đã lưu thông tin");
          }}
        />
      ) : null}
    </DashboardLayout>
  );
}
