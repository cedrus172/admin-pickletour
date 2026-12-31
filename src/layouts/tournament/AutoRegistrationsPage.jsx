// Đăng ký tự động: chọn giải, chọn nhóm vận động viên, xem thử danh sách rồi mới tạo đăng ký hàng loạt.
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { skipToken } from "@reduxjs/toolkit/query";
import { toast } from "react-toastify";

import { Alert, Button, CircularProgress, Slider, TextField } from "dreamspos/ui";
import {
  confirmDialog,
  Empty,
  Facts,
  fmtNumber,
  fmtRating,
  Fold,
  PageTop,
  Section,
  SwitchRow,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import TournamentPicker, { Choice } from "layouts/tournament/TournamentPicker";
import {
  useAutoGenerateRegistrationsMutation,
  useGetRegistrationsQuery,
  useGetTournamentQuery,
} from "slices/tournamentsApiSlice";

const clamp = (n, a, b) => Math.max(a, Math.min(b, Number(n) || 0));

const PAIR_METHODS = [
  { value: "balance", label: "Cân bằng", hint: "Người điểm cao ghép với người điểm thấp." },
  { value: "adjacent", label: "Ngang trình", hint: "Hai người có điểm sát nhau thành một cặp." },
  { value: "random", label: "Ngẫu nhiên", hint: "Ghép bất kỳ, không nhìn điểm." },
];
const PAYMENTS = [
  { value: "allUnpaid", label: "Tất cả chưa thanh toán" },
  { value: "allPaid", label: "Tất cả đã thanh toán" },
  { value: "ratio", label: "Một phần đã thanh toán", hint: "Hệ thống chọn ngẫu nhiên theo tỉ lệ." },
];

function limitText(t, singles) {
  if (!t) return "";
  const parts = [];
  if (t.singleCap > 0) parts.push(`mỗi người tối đa ${fmtRating(t.singleCap)}`);
  if (!singles && t.scoreCap > 0) parts.push(`tổng điểm đôi tối đa ${fmtRating(t.scoreCap)}`);
  if (!singles && t.scoreGap > 0) parts.push(`hai người chênh tối đa ${fmtRating(t.scoreGap)}`);
  return parts.join(", ");
}

// Vì sao không chọn được ai, nói theo số liệu máy chủ trả về
function whyEmpty(res) {
  const d = res?.diag || {};
  if (res?.reason === "FULL")
    return `Giải đã đủ chỗ (${fmtNumber(d.existCount)}/${fmtNumber(d.maxPairs)} đăng ký).`;
  if (d.candidatesTotal === 0)
    return "Không có tài khoản nào khớp khoảng điểm và các điều kiện đã chọn.";
  if (d.afterDedupe === 0)
    return `Tìm thấy ${fmtNumber(
      d.candidatesTotal
    )} người nhưng tất cả đã đăng ký giải này hoặc vượt điểm tối đa.`;
  if (d.rejectedByCaps)
    return "Có người phù hợp nhưng không cặp nào nằm trong giới hạn điểm của giải.";
  return "Không đủ người để ghép cặp.";
}

export default function AutoRegistrationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tournamentId = searchParams.get("t") || "";

  const tour = useGetTournamentQuery(tournamentId || skipToken, {
    refetchOnMountOrArgChange: true,
  });
  const regsQuery = useGetRegistrationsQuery(tournamentId || skipToken, {
    refetchOnMountOrArgChange: true,
  });
  const [autoGenerate, { isLoading: submitting }] = useAutoGenerateRegistrationsMutation();

  const tournament = tour.currentData;
  const regs = regsQuery.currentData;
  const singles = String(tournament?.eventType || "double") === "single";
  const unit = singles ? "người" : "cặp";
  const existCount = Array.isArray(regs) ? regs.length : regs?.count || 0;
  const maxPairs = Number(tournament?.maxPairs || 0);
  const limits = limitText(tournament, singles);

  const [form, setForm] = useState(() => ({
    count: 16,
    ratingMin: 2,
    ratingMax: 8,
    requireVerified: false,
    province: "",
    paymentMode: "allUnpaid",
    paidRatio: 50,
    pairMethod: "balance",
    enforceCaps: true,
    dedupeByUser: true,
    dedupeByPhone: true,
    onlyExampleDomain: false,
    onlyNotKyc: false,
    randomSeed: Date.now(),
  }));
  const [tried, setTried] = useState(null); // { res } của lần xem thử gần nhất, đổi lựa chọn thì bỏ
  const [action, setAction] = useState("");
  const resultRef = useRef(null);
  useEffect(() => {
    if (tried) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [tried]);

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setTried(null);
  };
  const changeTournament = (id) => {
    setSearchParams(id ? { t: id } : {});
    setTried(null);
  };

  const planned = tried ? (singles ? tried.singlesPlanned : tried.pairsPlanned) || 0 : 0;
  const preview = tried?.preview || [];
  const badRange = Number(form.ratingMin) > Number(form.ratingMax);
  const countText = useMemo(
    () =>
      `Đang có ${fmtNumber(existCount)} đăng ký${
        maxPairs > 0 ? `, còn ${fmtNumber(Math.max(0, maxPairs - existCount))} chỗ` : ""
      }`,
    [existCount, maxPairs]
  );

  const send = async (previewOnly) => {
    const body = {
      count: Math.max(1, Number(form.count) || 1),
      requireVerified: form.requireVerified,
      province: form.province.trim(),
      ratingMin: Number(form.ratingMin),
      ratingMax: Number(form.ratingMax),
      paymentMode: form.paymentMode,
      paidRatio: clamp(form.paidRatio, 0, 100) / 100,
      dedupeByUser: form.dedupeByUser,
      dedupeByPhone: form.dedupeByPhone,
      pairMethod: form.pairMethod,
      enforceCaps: form.enforceCaps,
      randomSeed: Number(form.randomSeed),
      dryRun: previewOnly,
    };
    if (form.onlyExampleDomain) body.onlyEmailSuffix = "example.com";
    if (form.onlyNotKyc) body.onlyNotKyc = true;

    setAction(previewOnly ? "preview" : "create");
    try {
      const res = await autoGenerate({ tourId: tournamentId, body }).unwrap();
      if (previewOnly) {
        setTried(res);
        return;
      }
      setTried(null);
      if (res?.created) toast.success(`Đã tạo ${fmtNumber(res.created)} đăng ký.`);
      else toast.warning(`Chưa tạo được đăng ký nào. ${whyEmpty(res)}`);
      regsQuery.refetch();
    } catch (e) {
      toast.error(e?.data?.message || e?.error || "Không tạo được đăng ký. Thử lại sau ít phút.");
    } finally {
      setAction("");
    }
  };

  const create = async () => {
    const pay = PAYMENTS.find((p) => p.value === form.paymentMode).label.toLowerCase();
    const ok = await confirmDialog({
      title: `Tạo ${fmtNumber(planned)} đăng ký?`,
      text: `Thêm vào giải “${tournament?.name}”, ${
        form.paymentMode === "ratio" ? `khoảng ${form.paidRatio}% đã thanh toán` : pay
      }. Muốn bỏ thì phải xoá trong danh sách đăng ký.`,
      confirm: `Tạo ${fmtNumber(planned)} đăng ký`,
    });
    if (ok) send(false);
  };

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Lấy vận động viên có sẵn trên hệ thống để thêm hàng loạt đăng ký vào một giải. Luôn xem thử trước khi tạo." />
      <div className="kit-stack">
        <Section title="1. Chọn giải">
          <TournamentPicker
            id={tournamentId}
            tournament={tournament}
            loading={tour.isFetching}
            error={tour.error}
            onRetry={tour.refetch}
            onChange={changeTournament}
            note={regsQuery.isFetching && !regs ? "Đang đếm đăng ký…" : regs ? countText : ""}
            disabled={submitting}
          />
          {tournamentId && regsQuery.error && !tour.error ? (
            <div className="rt-gap">
              <Alert
                severity="error"
                action={
                  <Button size="small" color="inherit" onClick={regsQuery.refetch}>
                    Tải lại
                  </Button>
                }
              >
                Không đếm được số đăng ký đang có của giải.
              </Alert>
            </div>
          ) : null}
        </Section>

        {!tournamentId ? (
          <Section>
            <Empty
              icon="group_add"
              title="Chưa chọn giải"
              text="Chọn một giải ở trên để đặt số lượng và điều kiện chọn vận động viên."
            />
          </Section>
        ) : null}

        {tournament && !tour.error ? (
          <>
            <Section
              title="2. Chọn vận động viên"
              desc={
                limits
                  ? `Giới hạn điểm của giải: ${limits}.`
                  : "Giải này không giới hạn điểm trình."
              }
            >
              <div className="rt-fields">
                <TextField
                  type="number"
                  label={singles ? "Số người cần thêm" : "Số cặp cần thêm"}
                  value={form.count}
                  onChange={(e) => set({ count: e.target.value })}
                  onBlur={() =>
                    setForm((f) => ({ ...f, count: Math.max(1, Number(f.count) || 1) }))
                  }
                  inputProps={{ min: 1 }}
                />
                <TextField
                  label="Tỉnh, thành phố"
                  value={form.province}
                  onChange={(e) => set({ province: e.target.value })}
                  placeholder="Để trống là lấy cả nước"
                />
                <div className="rt-wide">
                  <span className="rt-label">Điểm trình {singles ? "đơn" : "đôi"}</span>
                  <div className="rt-range">
                    <TextField
                      type="number"
                      label="Từ"
                      value={form.ratingMin}
                      onChange={(e) => set({ ratingMin: e.target.value })}
                      inputProps={{ min: 0, max: 10, step: 0.1 }}
                      error={badRange}
                    />
                    <Slider
                      value={[Number(form.ratingMin) || 0, Number(form.ratingMax) || 0]}
                      min={0}
                      max={10}
                      step={0.1}
                      valueLabelDisplay="auto"
                      onChange={(_, v) => set({ ratingMin: v[0], ratingMax: v[1] })}
                    />
                    <TextField
                      type="number"
                      label="Đến"
                      value={form.ratingMax}
                      onChange={(e) => set({ ratingMax: e.target.value })}
                      inputProps={{ min: 0, max: 10, step: 0.1 }}
                      error={badRange}
                    />
                  </div>
                  <span className="kit-sub">
                    {badRange
                      ? "Điểm “Từ” đang lớn hơn điểm “Đến”."
                      : "Tài khoản chưa có điểm được tính là 3.5."}
                  </span>
                </div>
                {!singles ? (
                  <div className="rt-wide">
                    <span className="rt-label">Cách ghép đôi</span>
                    <Choice
                      name="pairMethod"
                      value={form.pairMethod}
                      onChange={(pairMethod) => set({ pairMethod })}
                      options={PAIR_METHODS}
                    />
                  </div>
                ) : null}
              </div>
              <div className="rt-switches rt-gap">
                <SwitchRow
                  label="Theo giới hạn điểm của giải"
                  hint={limits || "Giải này không đặt giới hạn."}
                  checked={form.enforceCaps}
                  onChange={(enforceCaps) => set({ enforceCaps })}
                />
                <SwitchRow
                  label="Chỉ lấy tài khoản đã xác thực"
                  checked={form.requireVerified}
                  onChange={(requireVerified) => set({ requireVerified })}
                />
                <SwitchRow
                  label="Bỏ qua người đã đăng ký giải này"
                  checked={form.dedupeByUser}
                  onChange={(dedupeByUser) => set({ dedupeByUser })}
                />
                <SwitchRow
                  label="Bỏ qua số điện thoại đã đăng ký"
                  checked={form.dedupeByPhone}
                  onChange={(dedupeByPhone) => set({ dedupeByPhone })}
                />
                <SwitchRow
                  label="Chỉ lấy tài khoản mẫu"
                  hint="Tài khoản có email đuôi @example.com, dùng khi chạy thử."
                  checked={form.onlyExampleDomain}
                  onChange={(onlyExampleDomain) => set({ onlyExampleDomain })}
                />
                <SwitchRow
                  label="Chỉ lấy người chưa xác minh danh tính"
                  hint="Người chưa được duyệt giấy tờ tuỳ thân."
                  checked={form.onlyNotKyc}
                  onChange={(onlyNotKyc) => set({ onlyNotKyc })}
                />
              </div>
            </Section>

            <Section title="3. Lệ phí" desc="Trạng thái thanh toán ghi cho các đăng ký sắp tạo.">
              <Choice
                name="paymentMode"
                value={form.paymentMode}
                onChange={(paymentMode) => set({ paymentMode })}
                options={PAYMENTS}
              />
              {form.paymentMode === "ratio" ? (
                <div className="rt-gap">
                  <span className="rt-label">Đã thanh toán khoảng {form.paidRatio}%</span>
                  <Slider
                    value={form.paidRatio}
                    min={0}
                    max={100}
                    step={1}
                    valueLabelDisplay="auto"
                    onChange={(_, v) => set({ paidRatio: v })}
                  />
                </div>
              ) : null}
              <div className="rt-gap">
                <Fold title="Tuỳ chọn nâng cao">
                  <TextField
                    type="number"
                    label="Mã ngẫu nhiên"
                    value={form.randomSeed}
                    onChange={(e) => set({ randomSeed: e.target.value })}
                    helperText="Giữ nguyên mã thì lần tạo thật chọn đúng những người đã xem thử. Đổi mã để ra danh sách khác."
                  />
                </Fold>
              </div>
            </Section>

            {tried ? (
              <div ref={resultRef} className="rt-anchor">
                <Section
                  title="4. Danh sách xem thử"
                  desc={
                    planned
                      ? `Sẽ thêm ${fmtNumber(planned)} ${unit}. Chưa có gì được lưu.`
                      : "Chưa có gì được lưu."
                  }
                  flush={Boolean(planned)}
                >
                  {planned ? (
                    <>
                      {planned < Number(form.count) ? (
                        <div style={{ padding: "0 20px 12px" }}>
                          <Alert severity="warning">
                            {Number.isFinite(tried.diag?.capacityLeft) &&
                            planned >= tried.diag.capacityLeft
                              ? `Giải chỉ còn ${fmtNumber(
                                  tried.diag.capacityLeft
                                )} chỗ nên thêm được ${fmtNumber(planned)} trên ${fmtNumber(
                                  form.count
                                )} ${unit}.`
                              : `Chỉ tìm được ${fmtNumber(planned)} trên ${fmtNumber(
                                  form.count
                                )} ${unit} cần thêm. Nới khoảng điểm hoặc tắt bớt điều kiện để có nhiều hơn.`}
                          </Alert>
                        </div>
                      ) : null}
                      <table className="kit-table">
                        <thead>
                          <tr>
                            <th>STT</th>
                            <th>{singles ? "Vận động viên" : "Người 1"}</th>
                            {singles ? <th>Số điện thoại</th> : <th>Người 2</th>}
                            <th className="kit-end">{singles ? "Điểm" : "Tổng điểm"}</th>
                            {singles ? null : <th className="kit-end">Chênh</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {preview.map((p, i) => (
                            <tr key={p.userId || `${p.a?.id}-${p.b?.id}`}>
                              <td>{i + 1}</td>
                              {(singles ? [p] : [p.a, p.b]).map((u) => (
                                <td key={u.id || u.userId}>
                                  <strong>{u.name}</strong>
                                  <div className="kit-sub">
                                    {[u.nickname, singles ? "" : `điểm ${fmtRating(u.score)}`]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </div>
                                </td>
                              ))}
                              {singles ? <td>{p.phone}</td> : null}
                              <td className="kit-end">{fmtRating(singles ? p.score : p.sum)}</td>
                              {singles ? null : <td className="kit-end">{fmtRating(p.gap)}</td>}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </>
                  ) : (
                    <Empty icon="person_search" title="Không chọn được ai" text={whyEmpty(tried)} />
                  )}
                  {tried.diag?.candidatesTotal !== undefined ? (
                    <div style={{ padding: planned ? "0 20px 12px" : 0 }}>
                      <Fold title="Hệ thống đã lọc thế nào">
                        <Facts
                          rows={[
                            ["Người khớp điều kiện", fmtNumber(tried.diag.candidatesTotal)],
                            ["Còn lại sau khi bỏ trùng", fmtNumber(tried.diag.afterDedupe)],
                            tried.diag.rejectedByCaps !== undefined
                              ? [
                                  "Lượt ghép bị loại vì giới hạn điểm",
                                  fmtNumber(tried.diag.rejectedByCaps),
                                ]
                              : null,
                          ]}
                        />
                      </Fold>
                    </div>
                  ) : null}
                </Section>
              </div>
            ) : null}

            <div className="rt-bar">
              <div>
                <strong>
                  {planned
                    ? `Sẵn sàng tạo ${fmtNumber(planned)} đăng ký`
                    : `Cần thêm ${fmtNumber(form.count)} ${unit}`}
                </strong>
                <span className="kit-sub">
                  {planned
                    ? "Đổi lựa chọn ở trên thì phải xem thử lại."
                    : "Xem thử không lưu gì, chỉ cho biết sẽ chọn những ai."}
                </span>
              </div>
              <div className="rt-actions">
                <Button
                  variant={planned ? "outlined" : "contained"}
                  color={planned ? "inherit" : "primary"}
                  disabled={submitting || badRange}
                  startIcon={
                    action === "preview" ? (
                      <CircularProgress size={16} color="inherit" />
                    ) : undefined
                  }
                  onClick={() => send(true)}
                >
                  {planned ? "Xem thử lại" : "Xem thử danh sách"}
                </Button>
                {planned ? (
                  <Button
                    variant="contained"
                    disabled={submitting}
                    startIcon={
                      action === "create" ? (
                        <CircularProgress size={16} color="inherit" />
                      ) : undefined
                    }
                    onClick={create}
                  >
                    {`Tạo ${fmtNumber(planned)} đăng ký`}
                  </Button>
                ) : null}
              </div>
            </div>
          </>
        ) : null}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
