// Công cụ tra cứu mã kết nối Facebook, nằm trong trang Kết nối YouTube.
/* eslint-disable react/prop-types */
import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { Alert, Avatar, Button, LinearProgress, TextField } from "dreamspos/ui";
import { Fold, MoreMenu, Tag, fmtNumber } from "dreamspos/kit";
import { useFbPageInfoBulkMutation } from "slices/facebookAdminApiSlice";
import { OutLink, copyText, errText, viFb } from "./liveShared";

const DEFAULT_FIELDS = "id,name,link,category,fan_count,followers_count,picture{url},cover";

const parseTokens = (input) =>
  String(input || "")
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

const getPicUrl = (data) => data?.picture?.data?.url || data?.picture?.url || "";
const maskToken = (t = "") => {
  const s = String(t || "");
  if (!s) return "";
  return s.length <= 16 ? "••••••" : `${s.slice(0, 6)}…${s.slice(-4)}`;
};

function PageRow({ page, note, ok = true }) {
  const id = page?.id || "";
  const name = page?.name || "Trang chưa có tên";
  const token = page?.access_token || "";
  const link = page?.link || (id ? `https://www.facebook.com/${id}` : "");
  const sub = [
    page?.category,
    typeof page?.fan_count === "number" ? `${fmtNumber(page.fan_count)} lượt thích` : "",
    typeof page?.followers_count === "number" ? `${fmtNumber(page.followers_count)} người theo dõi` : "",
  ].filter(Boolean);
  return (
    <li className="kit-item lv-chat" style={{ padding: "10px 0" }}>
      <Avatar src={getPicUrl(page)} alt="" sx={{ width: 36, height: 36 }}>
        {name.slice(0, 1).toUpperCase()}
      </Avatar>
      <div>
        <span className="lv-name">{name}</span> {ok ? null : <Tag tone="bad">Có lỗi</Tag>}
        {sub.length ? <div className="kit-sub">{sub.join(", ")}</div> : null}
        <div className="kit-sub">
          Mã trang {id || "chưa rõ"}
          {token ? `, mã kết nối ${maskToken(token)}` : ""}
          {note ? `, ${note}` : ""}
        </div>
      </div>
      <div className="lv-do">
        <OutLink href={link}>Mở</OutLink>
        <MoreMenu
          label={`Thao tác khác với ${name}`}
          items={[
            { label: "Chép mã trang", icon: "tag", disabled: !id, onClick: () => copyText(id) },
            token
              ? {
                  label: "Chép mã kết nối của trang",
                  hint: "Mã bí mật, không gửi cho người khác",
                  icon: "key",
                  onClick: () => copyText(token, "Đã chép mã kết nối của trang"),
                }
              : null,
          ]}
        />
      </div>
    </li>
  );
}

function Result({ r }) {
  const preview = r?.tokenPreview || "chưa rõ";
  if (r?.kind === "user") {
    const name = r?.me?.name || "Tài khoản chưa có tên";
    const id = r?.me?.id || "";
    const pages = Array.isArray(r?.pages) ? r.pages : [];
    return (
      <div>
        <div className="kit-row">
          <span className="lv-name">{name}</span>
          <Tag tone={r?.ok ? "good" : "bad"}>{r?.ok ? "Mã dùng được" : "Mã có lỗi"}</Tag>
          <Tag>Mã của tài khoản</Tag>
          <Tag>{pages.length} trang</Tag>
          {id ? (
            <button type="button" className="kit-link" onClick={() => copyText(id)}>
              Chép mã tài khoản
            </button>
          ) : null}
        </div>
        <div className="kit-sub">
          Mã {preview}
          {id ? `, tài khoản ${id}` : ""}
        </div>
        {r?.note ? <div className="kit-sub">{viFb(r.note)}</div> : null}
        {pages.length ? (
          <ul className="kit-list">
            {pages.map((p) => (
              <PageRow key={p.id || p.name} page={p} />
            ))}
          </ul>
        ) : (
          <Alert severity="warning" sx={{ mt: 1 }}>
            Tài khoản này không thấy trang nào. Kiểm tra tài khoản có phải quản trị viên trang không, và mã đã
            cấp quyền xem danh sách trang chưa.
          </Alert>
        )}
      </div>
    );
  }
  if (r?.kind === "page") {
    return (
      <ul className="kit-list">
        <PageRow page={r?.data || {}} ok={Boolean(r?.ok)} note={`mã đã nhập ${preview}`} />
      </ul>
    );
  }
  const code = r?.error?.code;
  const sub = r?.error?.subcode;
  return (
    <div>
      <div className="kit-row">
        <span className="lv-name">Mã {preview}</span>
        <Tag tone="bad">Không dùng được</Tag>
      </div>
      <div className="lv-err">{viFb(r?.error?.message) || "Facebook không cho biết lý do."}</div>
      {code === 190 && sub === 459 ? (
        <div className="kit-sub">
          Facebook đang khoá xác minh tài khoản. Đăng nhập facebook.com, làm theo bước xác minh rồi thử lại.
        </div>
      ) : null}
      {code !== undefined || sub !== undefined ? (
        <div className="kit-sub">
          Mã lỗi Facebook {[code, sub].filter((v) => v !== undefined && v !== null).join(", ")}
        </div>
      ) : null}
    </div>
  );
}

export default function FbPageInfoBulk() {
  const [tokensText, setTokensText] = useState("");
  const [fields, setFields] = useState(DEFAULT_FIELDS);
  const [show, setShow] = useState(false);
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState("");
  const tokens = useMemo(() => parseTokens(tokensText), [tokensText]);
  const [fbPageInfoBulk, { isLoading }] = useFbPageInfoBulkMutation();

  const run = async () => {
    try {
      setErr("");
      setRows([]);
      if (!tokens.length) {
        setErr("Chưa nhập mã nào.");
        return;
      }
      const data = await fbPageInfoBulk({ tokens: tokensText, fields }).unwrap();
      setRows(Array.isArray(data?.results) ? data.results : []);
      toast.success(`Đã tra cứu ${data?.count || (data?.results || []).length} mã`);
    } catch (e) {
      setErr(viFb(errText(e, "Chưa tra cứu được")));
    }
  };

  const okCount = rows.filter((x) => x?.ok).length;
  const pageCount = rows.reduce(
    (acc, r) => acc + (Array.isArray(r?.pages) ? r.pages.length : 0) + (r?.kind === "page" ? 1 : 0),
    0
  );

  return (
    <div className="lv-form">
      <p className="kit-sub" style={{ margin: 0 }}>
        Dán mã bất kỳ để biết mã đó của ai, còn dùng được không và quản lý những trang nào.
      </p>
      <div className={show ? undefined : "lv-masked"}>
        <TextField
          label="Các mã cần tra cứu"
          value={tokensText}
          onChange={(e) => setTokensText(e.target.value)}
          multiline
          minRows={3}
          fullWidth
          autoComplete="off"
          inputProps={{ spellCheck: false }}
          helperText={`Mỗi mã một dòng hoặc cách nhau bằng dấu phẩy. Đã nhập ${tokens.length} mã.`}
        />
      </div>
      <Fold title="Thông tin lấy về cho mã của trang">
        <TextField
          label="Các trường hỏi Facebook"
          value={fields}
          onChange={(e) => setFields(e.target.value)}
          fullWidth
          helperText="Chỉ áp dụng cho mã của trang. Với mã của tài khoản, hệ thống luôn lấy danh sách trang."
        />
      </Fold>
      <div className="kit-row">
        <Button variant="outlined" color="inherit" onClick={run} disabled={isLoading || !tokens.length}>
          {isLoading ? "Đang tra cứu…" : "Tra cứu"}
        </Button>
        {tokensText ? (
          <button type="button" className="kit-link" onClick={() => setShow((v) => !v)}>
            {show ? "Che mã" : "Hiện mã"}
          </button>
        ) : null}
        {tokensText || rows.length || err ? (
          <button
            type="button"
            className="kit-link"
            disabled={isLoading}
            onClick={() => {
              setTokensText("");
              setRows([]);
              setErr("");
            }}
          >
            Xoá hết
          </button>
        ) : null}
      </div>
      {isLoading ? <LinearProgress /> : null}
      {err ? <Alert severity="error">{err}</Alert> : null}
      {rows.length ? (
        <>
          <div className="kit-row">
            <Tag tone="good">{okCount} mã dùng được</Tag>
            {rows.length - okCount ? <Tag tone="bad">{rows.length - okCount} mã lỗi</Tag> : null}
            <Tag>{pageCount} trang</Tag>
          </div>
          {rows.map((r, i) => (
            // eslint-disable-next-line react/no-array-index-key
            <Result key={`${r?.tokenPreview}-${i}`} r={r} />
          ))}
        </>
      ) : null}
    </div>
  );
}
