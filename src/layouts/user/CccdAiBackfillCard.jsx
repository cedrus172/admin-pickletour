// Điền hồ sơ còn thiếu bằng cách để AI đọc ảnh căn cước. Tìm danh sách trước, rồi đọc thử, điền ô trống hoặc ghi đè.
/* eslint-disable react/prop-types */
import { useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import { Alert, Button, TextField } from "dreamspos/ui";
import { Empty, Fold, MoreMenu, Section, Tag, confirmDialog, fmtDate } from "dreamspos/kit";
import {
  useBackfillCccdMutation,
  useBatchFillCccdForUsersMutation,
  useFillCccdForUserMutation,
} from "slices/adminApiSlice";
import { Person, errorText } from "./ndShared";
import { GENDER_LABEL } from "./userConstants";

const MISSING_FIELD_LABEL = {
  name: "Thiếu họ tên",
  nickname: "Thiếu biệt danh",
  dob: "Thiếu ngày sinh",
  gender: "Thiếu giới tính",
  province: "Thiếu tỉnh, thành phố",
  cccd: "Thiếu số căn cước",
};
const hasPhoto = (u) => Boolean(u.hasFront || u.hasBack);
const readLine = (ex) =>
  [
    ["Họ tên", ex.name],
    ["Biệt danh gợi ý", ex.nickname],
    ["Số căn cước", ex.cccd],
    ["Ngày sinh", ex.dob ? fmtDate(ex.dob, String(ex.dob)) : ""],
    ["Giới tính", GENDER_LABEL[ex.gender] || ex.gender],
    ["Tỉnh", ex.province],
  ]
    .map(([k, v]) => `${k}: ${v || "không đọc được"}`)
    .join(" · ");

export default function CccdAiBackfillCard() {
  const [limit, setLimit] = useState(10);
  const [list, setList] = useState(null); // người tìm được, chưa ghi gì
  const [result, setResult] = useState(null); // kết quả lần điền luôn
  const [read, setRead] = useState({}); // id → { extracted } hoặc { error }
  const [busy, setBusy] = useState(null); // { kind, id? }

  const [backfill, { isLoading: searching }] = useBackfillCccdMutation();
  const [fillOne] = useFillCccdForUserMutation();
  const [fillMany] = useBatchFillCccdForUsersMutation();
  const working = Boolean(busy) || searching;
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 50);
  const names = Object.fromEntries((list || []).map((u) => [u.id, u.name || u.nickname]));

  const drop = (ids) => {
    const gone = new Set(ids.map(String));
    setList((prev) => (prev || []).filter((u) => !gone.has(String(u.id))));
  };

  const find = async () => {
    setResult(null);
    setRead({});
    try {
      const res = await backfill({ limit: safeLimit, dryRun: true }).unwrap();
      setList(Array.isArray(res?.users) ? res.users : []);
    } catch (err) {
      setList(null);
      toast.error(errorText(err));
    }
  };
  const fillNow = async () => {
    const ok = await confirmDialog({
      title: `Điền luôn cho tối đa ${safeLimit} người?`,
      text: "AI đọc ảnh căn cước và ghi thẳng vào các ô còn trống trong hồ sơ, không xem trước. Ô đã có thông tin được giữ nguyên.",
      confirm: "Điền luôn",
    });
    if (!ok) return;
    try {
      const res = await backfill({ limit: safeLimit, dryRun: false }).unwrap();
      setResult(res);
      setList(null);
      toast.success(`Đã cập nhật ${res?.updated ?? 0} hồ sơ`);
    } catch (err) {
      setResult(null);
      toast.error(errorText(err));
    }
  };

  const readOne = async (u) => {
    setBusy({ kind: "read", id: u.id });
    try {
      const res = await fillOne({ id: u.id, dryRun: true }).unwrap();
      setRead((r) => ({ ...r, [u.id]: { extracted: res?.extracted || {} } }));
    } catch (err) {
      setRead((r) => ({ ...r, [u.id]: { error: errorText(err) } }));
    } finally {
      setBusy(null);
    }
  };
  const writeOne = async (u, overwrite) => {
    const who = u.name || u.nickname || "người này";
    const ok = await confirmDialog({
      title: overwrite ? "Ghi đè hồ sơ theo căn cước?" : "Điền ô trống từ căn cước?",
      text: overwrite
        ? `Họ tên, ngày sinh, giới tính, tỉnh và số căn cước của ${who} sẽ bị thay, kể cả phần đã nhập trước đó.`
        : `Chỉ điền những ô ${who} còn thiếu, trừ biệt danh. Phần đã nhập được giữ nguyên.`,
      confirm: overwrite ? "Ghi đè" : "Điền ô trống",
      danger: overwrite,
    });
    if (!ok) return;
    setBusy({ kind: overwrite ? "overwrite" : "fill", id: u.id });
    try {
      await fillOne({ id: u.id, dryRun: false, overwrite }).unwrap();
      toast.success(overwrite ? `Đã ghi đè hồ sơ của ${who}` : `Đã điền hồ sơ của ${who}`);
      drop([u.id]);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  const runAll = async (overwrite) => {
    const ids = (list || []).filter(hasPhoto).map((u) => u.id);
    const skipped = (list || []).length - ids.length;
    if (!ids.length) {
      toast.info("Không có ai trong danh sách có ảnh căn cước để đọc");
      return;
    }
    const ok = await confirmDialog({
      title: overwrite
        ? `Ghi đè hồ sơ của ${ids.length} người?`
        : `Đọc thử ảnh của ${ids.length} người?`,
      text: overwrite
        ? "Họ tên, ngày sinh, giới tính, tỉnh và số căn cước sẽ bị thay bằng thông tin AI đọc được. Không tự hoàn tác được."
        : "Chỉ đọc và hiện kết quả bên dưới, chưa ghi vào hồ sơ. Có thể mất vài phút.",
      confirm: overwrite ? "Ghi đè tất cả" : "Đọc thử tất cả",
      danger: overwrite,
    });
    if (!ok) return;
    setBusy({ kind: overwrite ? "overwriteAll" : "readAll" });
    try {
      const res = await fillMany({ ids, dryRun: !overwrite, overwrite }).unwrap();
      const items = Array.isArray(res?.results) ? res.results : [];
      const good = items.filter((r) => !r.error);
      const success = typeof res?.success === "number" ? res.success : good.length;
      const failed = typeof res?.failed === "number" ? res.failed : items.length - good.length;
      setRead((r) => ({
        ...r,
        ...Object.fromEntries(
          items
            .filter((i) => i.error || !overwrite)
            .map((i) => [i.id, i.error ? { error: i.error } : { extracted: i.extracted || {} }])
        ),
      }));
      if (overwrite) drop(good.map((i) => i.id));
      const text = [
        `${overwrite ? "Đã ghi đè" : "Đã đọc"} ${success} người`,
        skipped ? `bỏ qua ${skipped} người thiếu ảnh` : "",
        failed ? `${failed} người bị lỗi, xem lý do ở từng dòng` : "",
      ]
        .filter(Boolean)
        .join(", ");
      if (failed) toast.warning(text);
      else toast.success(text);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  const results = Array.isArray(result?.results) ? result.results : [];

  return (
    <>
      <Section
        title="Tìm hồ sơ còn thiếu"
        desc="Tìm người đã gửi ảnh căn cước nhưng hồ sơ còn ô trống, rồi để AI đọc ảnh và điền giúp."
      >
        <div className="kit-row" style={{ alignItems: "flex-end" }}>
          <TextField
            label="Số người mỗi lần (tối đa 50)"
            type="number"
            size="small"
            value={limit}
            onChange={(e) =>
              setLimit(e.target.value === "" ? "" : Math.max(1, Number(e.target.value) || 1))
            }
            inputProps={{ min: 1, max: 50 }}
            sx={{ width: 220 }}
          />
          <Button
            variant="contained"
            disabled={working}
            startIcon={<Icon>search</Icon>}
            onClick={find}
          >
            {searching ? "Đang chạy…" : "Tìm và xem trước"}
          </Button>
          <Button variant="outlined" color="inherit" disabled={working} onClick={fillNow}>
            Điền luôn, không xem trước
          </Button>
        </div>
      </Section>

      {list ? (
        <Section
          flush
          title={`${list.length} người cần điền`}
          desc="Chưa có gì được ghi. Đọc thử để xem AI đọc được gì trước khi điền."
          actions={
            list.length ? (
              <>
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  disabled={working}
                  onClick={() => runAll(false)}
                >
                  {busy?.kind === "readAll" ? "Đang đọc tất cả…" : "Đọc thử tất cả"}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="error"
                  disabled={working}
                  onClick={() => runAll(true)}
                >
                  {busy?.kind === "overwriteAll" ? "Đang ghi đè…" : "Ghi đè tất cả"}
                </Button>
              </>
            ) : null
          }
        >
          {list.length ? (
            <ul className="kit-list">
              {list.map((u) => {
                const missing = Array.isArray(u.missingFields) ? u.missingFields : [];
                const got = read[u.id];
                const mine = busy?.id === u.id ? busy.kind : "";
                return (
                  <li className="nd-req" key={u.id}>
                    <div className="nd-req-main">
                      <Person
                        user={u}
                        name={u.name || u.nickname || "Chưa có tên"}
                        sub={u.name && u.nickname ? u.nickname : null}
                      />
                      <div className="nd-tags">
                        {hasPhoto(u) ? null : <Tag tone="bad">Thiếu ảnh căn cước</Tag>}
                        {missing.map((f) => (
                          <Tag key={f} tone="warn">
                            {MISSING_FIELD_LABEL[f] || f}
                          </Tag>
                        ))}
                      </div>
                      {got?.extracted ? (
                        <div className="nd-sub">Đọc được: {readLine(got.extracted)}</div>
                      ) : null}
                      {got?.error ? <Alert severity="error">{got.error}</Alert> : null}
                    </div>
                    <div className="nd-req-do">
                      <Button
                        size="small"
                        variant="outlined"
                        color="inherit"
                        disabled={working || !hasPhoto(u)}
                        onClick={() => readOne(u)}
                      >
                        {mine === "read" ? "Đang đọc…" : "Đọc thử"}
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={working || !hasPhoto(u)}
                        onClick={() => writeOne(u, false)}
                      >
                        {mine === "fill" ? "Đang điền…" : "Điền ô trống"}
                      </Button>
                      <MoreMenu
                        items={[
                          {
                            label: "Ghi đè hồ sơ theo ảnh",
                            hint: "Thay cả phần đã nhập",
                            icon: "edit_note",
                            danger: true,
                            disabled: working || !hasPhoto(u),
                            onClick: () => writeOne(u, true),
                          },
                        ]}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty
              icon="task_alt"
              title="Không còn ai cần điền"
              text="Mọi người đã gửi ảnh căn cước đều có hồ sơ đủ thông tin."
            />
          )}
        </Section>
      ) : null}

      {result ? (
        <Section
          flush
          title={`Đã cập nhật ${result.updated ?? 0} hồ sơ`}
          desc={`Tìm thấy ${result.totalCandidates ?? results.length} người còn thiếu thông tin.`}
        >
          {results.length ? (
            <ul className="kit-list">
              {results.map((r) => (
                <li className="nd-req" key={r.id}>
                  <div className="nd-req-main">
                    <strong>{r.extracted?.name || names[r.id] || "Chưa có tên"}</strong>
                    {r.error ? <div className="nd-sub">{r.error}</div> : null}
                    <Fold title="Mã người dùng">
                      <span className="nd-code">{r.id}</span>
                    </Fold>
                  </div>
                  <div className="nd-req-do">
                    <Tag tone={r.error ? "bad" : r.changed ? "good" : "default"}>
                      {r.error ? "Lỗi" : r.changed ? "Đã điền" : "Không thay đổi"}
                    </Tag>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="task_alt" title="Không có ai cần điền" />
          )}
        </Section>
      ) : null}
    </>
  );
}
