// Công cụ đổi mã Facebook ngắn hạn sang dài hạn, nằm trong trang Kết nối YouTube.
import { useCallback, useState } from "react";
import { toast } from "react-toastify";
import { Alert, Button, TextField } from "dreamspos/ui";
import { Facts, Fold, fmtDateTime } from "dreamspos/kit";
import { useExchangeLongUserTokenMutation } from "slices/adminFacebookApi";
import { SecretField, errText, viFb } from "./liveShared";

export default function FbLongUserTokenPage() {
  const [exchangeLong, { data: exchanged, isLoading: exchanging, error: exchangeError }] =
    useExchangeLongUserTokenMutation();

  const [shortToken, setShortToken] = useState("");
  const [appId, setAppId] = useState("");
  const [appSecret, setAppSecret] = useState("");

  const onExchange = useCallback(() => {
    if (!shortToken) return;
    const payload = { shortToken: shortToken.trim() };
    if (appId && appId.trim()) payload.appId = appId.trim();
    if (appSecret && appSecret.trim()) payload.appSecret = appSecret.trim();
    exchangeLong(payload);
  }, [shortToken, appId, appSecret, exchangeLong]);

  const pasteFromClipboard = useCallback(async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) setShortToken(t.trim());
    } catch {
      toast.error("Trình duyệt chặn việc dán. Hãy bấm vào ô rồi dán bằng bàn phím.");
    }
  }, []);

  return (
    <div className="lv-form">
      <p className="kit-sub" style={{ margin: 0 }}>
        Mã lấy từ công cụ của Facebook chỉ sống vài giờ. Đổi sang mã dài hạn để dùng khoảng 60 ngày và tạo
        được mã không hết hạn cho từng trang.
      </p>
      <TextField
        fullWidth
        label="Mã ngắn hạn"
        placeholder="Bắt đầu bằng EAA"
        type="password"
        autoComplete="off"
        value={shortToken}
        onChange={(e) => setShortToken(e.target.value)}
      />
      <Fold title="Dùng ứng dụng Facebook khác">
        <div className="lv-two">
          <TextField
            fullWidth
            label="Mã ứng dụng"
            value={appId}
            onChange={(e) => setAppId(e.target.value)}
            helperText="Để trống thì dùng ứng dụng mặc định của hệ thống."
          />
          <TextField
            fullWidth
            label="Khoá bí mật của ứng dụng"
            type="password"
            autoComplete="off"
            value={appSecret}
            onChange={(e) => setAppSecret(e.target.value)}
          />
        </div>
      </Fold>
      <div className="kit-row">
        <Button
          variant="outlined"
          color="inherit"
          onClick={onExchange}
          disabled={!shortToken || exchanging}
        >
          {exchanging ? "Đang đổi…" : "Đổi sang mã dài hạn"}
        </Button>
        <button type="button" className="kit-link" onClick={pasteFromClipboard}>
          Dán mã đã chép
        </button>
      </div>
      {exchangeError ? (
        <Alert severity="error">
          Chưa đổi được mã. {viFb(errText(exchangeError))} Kiểm tra mã còn hạn và đúng ứng dụng rồi thử lại.
        </Alert>
      ) : null}
      {exchanged?.longToken ? (
        <>
          <SecretField label="Mã dài hạn" value={exchanged.longToken} />
          <Facts
            rows={[
              ["Hết hạn", fmtDateTime(exchanged.expiresAt, "Facebook không cho biết")],
              Array.isArray(exchanged.scopes) && exchanged.scopes.length
                ? ["Quyền đã cấp", exchanged.scopes.join(", ")]
                : null,
              ["Loại mã", exchanged.tokenType || "bearer"],
            ]}
          />
        </>
      ) : null}
    </div>
  );
}
