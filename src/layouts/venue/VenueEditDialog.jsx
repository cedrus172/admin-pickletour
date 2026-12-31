/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "dreamspos/ui";
import { SwitchRow, fmtNumber } from "dreamspos/kit";
import { useUpdateVenueAdminMutation } from "slices/venueAdminApiSlice";
import { errorText } from "../noidung/parts";

const toForm = (v = {}) => ({
  name: v.name || "",
  phone: v.phone || "",
  address: v.address || "",
  province: v.province || "",
  description: v.description || "",
  defaultPricePerHour: v.defaultPricePerHour ?? 0,
  slotMinutes: v.slotMinutes ?? 60,
  depositPercent: v.depositPercent ?? 0,
  commissionPercent: v.commissionPercent ?? 0,
  cancelHoursBefore: v.cancelPolicy?.hoursBefore ?? 0,
  cancelNote: v.cancelPolicy?.note || "",
  bankShortName: v.bankShortName || "",
  bankCode: v.bankCode || "",
  bankAccountNumber: v.bankAccountNumber || "",
  bankAccountName: v.bankAccountName || "",
  clipAutoApprove: !!v.clipAutoApprove,
});

const RANGE = {
  slotMinutes: [15, 240, 15],
  depositPercent: [0, 100, 1],
  commissionPercent: [0, 100, 1],
  cancelHoursBefore: [0, 168, 1],
};
const outOfRange = (k, value) =>
  value !== "" && (Number(value) < RANGE[k][0] || Number(value) > RANGE[k][1]);

/** Hộp sửa thông tin cụm sân. `venue` là bản ghi đầy đủ, null là đóng. */
export default function VenueEditDialog({ venue, onClose, onSaved }) {
  const [f, setF] = useState(toForm());
  const [tried, setTried] = useState(false);
  const [update, { isLoading }] = useUpdateVenueAdminMutation();

  useEffect(() => {
    if (!venue) return;
    setF(toForm(venue));
    setTried(false);
  }, [venue]);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const noName = tried && !f.name.trim();
  const bad = Object.keys(RANGE).some((k) => outOfRange(k, f[k]));

  const save = async () => {
    setTried(true);
    if (!f.name.trim() || bad) return;
    try {
      await update({
        id: venue._id,
        name: f.name,
        phone: f.phone,
        address: f.address,
        province: f.province,
        description: f.description,
        defaultPricePerHour: Number(f.defaultPricePerHour) || 0,
        slotMinutes: Number(f.slotMinutes) || 60,
        depositPercent: Number(f.depositPercent) || 0,
        commissionPercent: Number(f.commissionPercent) || 0,
        cancelPolicy: { hoursBefore: Number(f.cancelHoursBefore) || 0, note: f.cancelNote },
        bankShortName: f.bankShortName,
        bankCode: f.bankCode,
        bankAccountNumber: f.bankAccountNumber,
        bankAccountName: f.bankAccountName,
        clipAutoApprove: f.clipAutoApprove,
      }).unwrap();
      toast.success("Đã lưu thông tin cụm sân");
      onSaved?.();
      onClose?.();
    } catch (e) {
      toast.error(errorText(e, "Chưa lưu được"));
    }
  };

  const text = (k, label, className, extra) => (
    <TextField
      className={className}
      label={label}
      value={f[k]}
      onChange={set(k)}
      fullWidth
      {...extra}
    />
  );
  const number = (k, label, className, hint) => {
    const [min, max, step] = RANGE[k];
    const wrong = outOfRange(k, f[k]);
    return (
      <TextField
        className={className}
        label={label}
        type="number"
        value={f[k]}
        onChange={set(k)}
        inputProps={{ min, max, step }}
        error={wrong}
        helperText={wrong ? `Nhập từ ${min} đến ${max}` : hint}
        fullWidth
      />
    );
  };

  return (
    <Dialog
      open={Boolean(venue)}
      onClose={isLoading ? undefined : onClose}
      maxWidth="md"
      fullWidth
    >
      <DialogTitle>Sửa cụm sân</DialogTitle>
      <DialogContent dividers>
        <div className="ct-form">
          {text("name", "Tên cụm sân", "ct-8", {
            required: true,
            error: noName,
            helperText: noName ? "Hãy nhập tên cụm sân" : undefined,
          })}
          {text("phone", "Điện thoại liên hệ", "ct-4")}
          {text("address", "Địa chỉ", "ct-8")}
          {text("province", "Tỉnh, thành phố", "ct-4")}
          {text("description", "Mô tả", undefined, { multiline: true, minRows: 2 })}

          <h6 className="ct-legend">Giá và cách đặt sân</h6>
          <TextField
            className="ct-6"
            label="Giá mặc định mỗi giờ (đồng)"
            inputProps={{ inputMode: "numeric" }}
            value={fmtNumber(f.defaultPricePerHour || 0)}
            onChange={(e) =>
              setF((s) => ({
                ...s,
                defaultPricePerHour: Number(e.target.value.replace(/[^\d]/g, "").slice(0, 9)),
              }))
            }
            helperText="Dùng khi sân chưa đặt khung giá riêng"
            fullWidth
          />
          {number("slotMinutes", "Mỗi ô giờ dài (phút)", "ct-6", "Khách đặt theo bội số của ô này")}
          {number("depositPercent", "Tiền cọc (%)", "ct-6", "0 là không cần cọc")}
          {number(
            "commissionPercent",
            "Hoa hồng PickleTour (%)",
            "ct-6",
            "Phần PickleTour giữ lại trên tiền sân"
          )}

          <h6 className="ct-legend">Huỷ sân</h6>
          {number("cancelHoursBefore", "Khách được tự huỷ trước (giờ)", "ct-4")}
          {text("cancelNote", "Ghi chú về chính sách huỷ", "ct-8")}

          <h6 className="ct-legend">Tài khoản nhận tiền</h6>
          {text("bankShortName", "Ngân hàng", "ct-6", { helperText: "Ví dụ: MBBank" })}
          {text("bankCode", "Mã ngân hàng", "ct-6", { helperText: "Ví dụ: MB" })}
          {text("bankAccountNumber", "Số tài khoản", "ct-6")}
          {text("bankAccountName", "Tên chủ tài khoản", "ct-6")}

          <h6 className="ct-legend">Cắt clip</h6>
          <div>
            <SwitchRow
              label="Tự duyệt yêu cầu cắt clip ngoài giờ đặt"
              hint="Khi tắt, chủ sân phải duyệt từng yêu cầu."
              checked={f.clipAutoApprove}
              onChange={(v) => setF((s) => ({ ...s, clipAutoApprove: v }))}
            />
          </div>
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="inherit" onClick={onClose} disabled={isLoading}>
          Huỷ
        </Button>
        <Button variant="contained" onClick={save} disabled={isLoading}>
          {isLoading ? "Đang lưu…" : "Lưu"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
