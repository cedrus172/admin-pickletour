// Bước chọn giải dùng chung cho trang Đăng ký tự động và Nhập đăng ký bằng AI.
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Icon from "@mui/material/Icon";
import { Link } from "react-router-dom";

import { Alert, Button, LinearProgress, TextField } from "dreamspos/ui";
import { fmtDateRange, Segments, Tag, TOURNAMENT_STATUS, statusOf } from "dreamspos/kit";
import { useListTournamentsQuery } from "slices/tournamentsApiSlice";
import "./registrationTools.css";

const STATUS = [
  { value: "all", label: "Tất cả" },
  { value: "upcoming", label: "Sắp diễn ra" },
  { value: "ongoing", label: "Đang diễn ra" },
  { value: "finished", label: "Đã kết thúc" },
];
const isSingle = (t) => String(t?.eventType || "double") === "single";
const lineOf = (t) =>
  [isSingle(t) ? "Đánh đơn" : "Đánh đôi", fmtDateRange(t?.startDate, t?.endDate, ""), t?.location]
    .filter(Boolean)
    .join(" · ");
const errorText = (err, fallback) => err?.data?.message || err?.error || fallback;

export function Choice({ name, value, onChange, options }) {
  return (
    <div className="rt-choice" role="radiogroup">
      {options.map((o) => (
        <label key={o.value} data-on={o.value === value || undefined}>
          <input
            type="radio"
            name={name}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
          />
          <strong>{o.label}</strong>
          {o.hint ? <small>{o.hint}</small> : null}
        </label>
      ))}
    </div>
  );
}

export default function TournamentPicker({
  id,
  tournament,
  loading,
  error,
  onRetry,
  onChange,
  note,
  disabled,
}) {
  const [status, setStatus] = useState("all");
  const [typed, setTyped] = useState("");
  const [keyword, setKeyword] = useState("");
  const [badImage, setBadImage] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setKeyword(typed.trim()), 300);
    return () => clearTimeout(timer);
  }, [typed]);

  const args = useMemo(
    () => ({
      page: 1,
      limit: 50,
      keyword,
      status: status === "all" ? "" : status,
      sort: "-createdAt",
    }),
    [keyword, status]
  );
  const list = useListTournamentsQuery(args, {
    skip: Boolean(id),
    refetchOnMountOrArgChange: true,
  });

  if (id) {
    if (error)
      return (
        <Alert
          severity="error"
          action={
            <>
              {onRetry ? (
                <Button size="small" color="inherit" onClick={onRetry}>
                  Tải lại
                </Button>
              ) : null}
              <Button size="small" color="inherit" onClick={() => onChange("")}>
                Chọn giải khác
              </Button>
            </>
          }
        >
          {error?.status === 404
            ? "Không tìm thấy giải này. Có thể giải đã bị xoá."
            : errorText(error, "Không tải được thông tin giải.")}
        </Alert>
      );
    if (loading || !tournament) return <LinearProgress />;
    const st = statusOf(TOURNAMENT_STATUS, tournament.status);
    return (
      <div className="rt-picked">
        {tournament.image && badImage !== tournament.image ? (
          <img src={tournament.image} alt="" onError={() => setBadImage(tournament.image)} />
        ) : (
          <i>
            <Icon>emoji_events</Icon>
          </i>
        )}
        <div>
          <strong>{tournament.name}</strong>
          <span className="kit-sub">{lineOf(tournament)}</span>
          {note ? <div className="kit-sub">{note}</div> : null}
        </div>
        <div className="rt-actions">
          <Tag tone={st.tone}>{st.label}</Tag>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            component={Link}
            to={`/admin/tournaments/${id}/registrations`}
          >
            Xem danh sách đăng ký
          </Button>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            disabled={disabled}
            onClick={() => onChange("")}
          >
            Chọn giải khác
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <Segments label="Tình trạng giải" value={status} onChange={setStatus} options={STATUS} />
      <div className="rt-pick rt-gap">
        <Autocomplete
          options={list.data?.list || []}
          value={null}
          inputValue={typed}
          onInputChange={(_, v, reason) => {
            if (reason !== "reset") setTyped(v);
          }}
          onChange={(_, v) => {
            if (v) onChange(v._id);
          }}
          filterOptions={(x) => x}
          getOptionLabel={(t) => t?.name || ""}
          isOptionEqualToValue={(a, b) => a?._id === b?._id}
          loading={list.isFetching}
          loadingText="Đang tìm giải…"
          noOptionsText={keyword ? `Không có giải nào khớp “${keyword}”` : "Chưa có giải nào"}
          openText="Mở danh sách"
          closeText="Đóng danh sách"
          clearText="Xoá chữ"
          renderOption={(props, t) => (
            <li {...props} key={t._id}>
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: "block" }}>{t.name}</strong>
                <span className="kit-sub">{lineOf(t)}</span>
              </div>
            </li>
          )}
          renderInput={(params) => (
            <TextField {...params} label="Tìm giải" placeholder="Gõ tên giải hoặc địa điểm" />
          )}
        />
      </div>
      {list.error ? (
        <div className="rt-gap">
          <Alert
            severity="error"
            action={
              <Button size="small" color="inherit" onClick={list.refetch}>
                Tải lại
              </Button>
            }
          >
            {errorText(list.error, "Không tải được danh sách giải.")}
          </Alert>
        </div>
      ) : null}
    </>
  );
}
