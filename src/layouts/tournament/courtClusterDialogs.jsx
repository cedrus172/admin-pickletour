/* eslint-disable react/prop-types */
// Các hộp thoại của trang cụm sân: thêm hoặc sửa cụm, thêm hoặc sửa sân, gán trận, mã QR trọng tài.
import { useState } from "react";
import { toast } from "react-toastify";

import QrSvg from "components/QrSvg";
import {
  Alert,
  Autocomplete,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "dreamspos/ui";
import { Fold, SwitchRow } from "dreamspos/kit";
import { teamName as seedName } from "./referee/matchInfo";
import { Choice, FormDialog, useSave } from "./liveParts";

export const STATION_STATUS = {
  idle: { label: "Sẵn sàng", tone: "good" },
  assigned: { label: "Đã gán trận", tone: "info" },
  live: { label: "Đang đấu", tone: "bad" },
  maintenance: { label: "Bảo trì", tone: "warn" },
};
const STATUS_OPTIONS = Object.entries(STATION_STATUS).map(([value, s]) => ({
  value,
  label: s.label,
}));

export const sid = (value) => {
  if (!value) return "";
  if (typeof value === "object" && value._id) return String(value._id);
  return String(value);
};

// Xem trước mã sân máy chủ sẽ sinh ra từ tên sân
function stationCode(name) {
  const base = String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "SAN";
}

const teamOf = (m, side) =>
  m?.[`team${side}Name`] ||
  m?.teams?.[side]?.name ||
  m?.[`pair${side}`]?.displayName ||
  m?.[`pair${side}`]?.name ||
  seedName(m, side);
export const matchTeams = (m) => `${teamOf(m, "A")} gặp ${teamOf(m, "B")}`;
export const matchCodeOf = (m) => m?.displayCode || m?.code || "Trận";

export function ClusterDialog({ cluster, onSave, onClose }) {
  const [form, setForm] = useState({
    name: cluster?.name || "",
    venueName: cluster?.venueName || "",
    description: cluster?.description || "",
    notes: cluster?.notes || "",
    isActive: cluster?.isActive !== false,
  });
  const { busy, error, setError, save } = useSave(onSave, onClose);
  const set = (k) => (e) => {
    setError("");
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };
  const submit = () => {
    if (!form.name.trim()) {
      setError("Chưa nhập tên cụm sân.");
      return;
    }
    save({
      name: form.name.trim(),
      venueName: form.venueName.trim(),
      description: form.description.trim(),
      notes: form.notes.trim(),
      isActive: form.isActive,
    });
  };
  return (
    <FormDialog
      title={cluster ? "Sửa cụm sân" : "Thêm cụm sân"}
      submitText={cluster ? "Lưu cụm sân" : "Thêm cụm sân"}
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={error}
    >
      <TextField
        size="small"
        fullWidth
        autoFocus
        label="Tên cụm sân"
        value={form.name}
        onChange={set("name")}
      />
      <TextField
        size="small"
        fullWidth
        label="Địa điểm"
        value={form.venueName}
        onChange={set("venueName")}
      />
      <TextField
        size="small"
        fullWidth
        multiline
        minRows={2}
        label="Mô tả"
        value={form.description}
        onChange={set("description")}
      />
      <TextField
        size="small"
        fullWidth
        multiline
        minRows={2}
        label="Ghi chú"
        value={form.notes}
        onChange={set("notes")}
      />
      <SwitchRow
        label="Đang dùng"
        hint="Tắt khi cụm sân tạm nghỉ."
        checked={form.isActive}
        onChange={(isActive) => setForm((f) => ({ ...f, isActive }))}
      />
    </FormDialog>
  );
}

export function StationDialog({ station, onSave, onClose }) {
  const [form, setForm] = useState({
    name: station?.name || "",
    status: station?.status || "idle",
    isActive: station?.isActive !== false,
  });
  const { busy, error, setError, save } = useSave(onSave, onClose);
  const submit = () => {
    if (!form.name.trim()) {
      setError("Chưa nhập tên sân.");
      return;
    }
    save({ name: form.name.trim(), status: form.status, isActive: form.isActive });
  };
  return (
    <FormDialog
      title={station ? "Sửa sân" : "Thêm sân"}
      submitText={station ? "Lưu sân" : "Thêm sân"}
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={error}
    >
      <TextField
        size="small"
        fullWidth
        autoFocus
        label="Tên sân"
        placeholder="Sân 1"
        value={form.name}
        onChange={(e) => {
          setError("");
          setForm((f) => ({ ...f, name: e.target.value }));
        }}
        helperText={`Mã sân tự sinh theo tên: ${stationCode(form.name)}`}
      />
      <Choice
        label="Trạng thái"
        value={form.status}
        onChange={(status) => setForm((f) => ({ ...f, status }))}
        options={STATUS_OPTIONS}
        hint="Thường tự đổi khi gán hoặc giải phóng trận. Chọn Bảo trì khi sân tạm hỏng."
      />
      <SwitchRow
        label="Đang dùng"
        hint="Tắt khi không xếp trận vào sân này."
        checked={form.isActive}
        onChange={(isActive) => setForm((f) => ({ ...f, isActive }))}
      />
    </FormDialog>
  );
}

export function AssignDialog({ station, matches, onSave, onClose }) {
  const current = station.currentMatch || null;
  const options =
    current && !matches.some((m) => sid(m) === sid(current)) ? [current, ...matches] : matches;
  const [match, setMatch] = useState(current);
  const { busy, error, setError, save } = useSave(onSave, onClose);
  const submit = () => {
    if (!match?._id) {
      setError("Chưa chọn trận.");
      return;
    }
    save(match._id);
  };
  return (
    <FormDialog
      title={`${current ? "Đổi trận" : "Gán trận"}: ${station.name}`}
      submitText="Gán vào sân"
      onClose={onClose}
      onSubmit={submit}
      busy={busy}
      error={error}
    >
      {options.length ? null : (
        <Alert severity="info">
          Chưa có trận nào chờ gán. Kiểm tra lại giải đã chọn dùng cụm sân này chưa.
        </Alert>
      )}
      <Autocomplete
        options={options}
        value={match}
        onChange={(_e, v) => {
          setError("");
          setMatch(v);
        }}
        isOptionEqualToValue={(a, b) => sid(a) === sid(b)}
        getOptionLabel={(m) =>
          [`${matchCodeOf(m)}: ${matchTeams(m)}`, m?.tournament?.name].filter(Boolean).join(" · ")
        }
        noOptionsText="Không có trận phù hợp"
        renderOption={(props, m) => (
          <li {...props} key={sid(m)}>
            <span>
              <strong>{matchCodeOf(m)}</strong> {matchTeams(m)}
              {m?.tournament?.name ? <span className="al-opt">{m.tournament.name}</span> : null}
            </span>
          </li>
        )}
        renderInput={(params) => (
          <TextField
            {...params}
            size="small"
            label="Trận"
            placeholder="Tìm theo mã trận hoặc tên đội"
          />
        )}
      />
      {current ? (
        <p className="kit-sub" style={{ margin: 0 }}>
          Sân đang có trận {matchCodeOf(current)}: {matchTeams(current)}.
        </p>
      ) : null}
    </FormDialog>
  );
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text || "");
    toast.success("Đã chép");
  } catch {
    toast.error("Trình duyệt không cho chép");
  }
}

export function RefereeQrDialog({ data, cluster, onClose }) {
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Mã QR cho trọng tài</DialogTitle>
      <DialogContent>
        <div className="al-form">
          <div>
            <strong>{data?.clusterName || cluster?.name}</strong>
            <div className="kit-sub">{data?.venueName || cluster?.venueName}</div>
          </div>
          {data?.qrPayload ? (
            <div className="al-qr">
              <QrSvg value={data.qrPayload} size={200} />
            </div>
          ) : null}
          <p className="kit-sub" style={{ margin: 0 }}>
            Trọng tài mở ứng dụng PickleTour, chọn Quét QR trọng tài rồi quét mã này để được chấm
            mọi sân trong cụm.
          </p>
          <Fold title="Gửi bằng đường dẫn hoặc chuỗi mã">
            <div className="al-form">
              <TextField
                size="small"
                fullWidth
                multiline
                label="Đường dẫn tham gia"
                value={data?.joinUrl || ""}
                InputProps={{ readOnly: true }}
              />
              <TextField
                size="small"
                fullWidth
                label="Chuỗi trong mã QR"
                value={data?.qrPayload || ""}
                InputProps={{ readOnly: true }}
              />
              <div className="kit-row">
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  onClick={() => copy(data?.joinUrl)}
                >
                  Chép đường dẫn
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  onClick={() => copy(data?.qrPayload)}
                >
                  Chép chuỗi mã
                </Button>
              </div>
            </div>
          </Fold>
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Đóng
        </Button>
      </DialogActions>
    </Dialog>
  );
}
