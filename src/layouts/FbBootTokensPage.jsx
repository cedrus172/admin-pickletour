/* eslint-disable react/prop-types */
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { Alert, Button, TextField } from "dreamspos/ui";
import {
  Empty,
  Facts,
  Fold,
  MoreMenu,
  PageTop,
  Section,
  Stats,
  SwitchRow,
  Tag,
  confirmDialog,
  fmtDateTime,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useInspectBootTokensQuery,
  useAddBootTokenMutation,
  useDeleteBootTokenMutation,
} from "slices/adminFacebookApi";
import { Health, LoadError, LoadingRows, errText, viFb } from "./liveShared";

function Account({ item, onDelete, deleting }) {
  const live = item.valid;
  const name = item.owner?.name || (live ? "Chưa lấy được tên tài khoản" : "Tài khoản mất kết nối");
  const pages = Array.isArray(item.pages) ? item.pages : [];
  return (
    <Section
      title={name}
      actions={
        <>
          <Tag tone={live ? "good" : "bad"}>{live ? "Kết nối tốt" : "Mất kết nối, cần thay mã"}</Tag>
          <MoreMenu
            label={`Thao tác khác với ${name}`}
            items={[
              {
                label: "Xoá tài khoản này",
                icon: "delete",
                danger: true,
                disabled: deleting,
                onClick: () => onDelete(item, name),
              },
            ]}
          />
        </>
      }
    >
      {live ? (
        <>
          <Facts
            rows={[
              ["Số trang quản lý", item.pageCount ?? 0],
              ["Hết hạn", item.neverExpires ? "Không hết hạn" : fmtDateTime(item.expiresAt)],
              item.dataAccessExpiresAt
                ? ["Quyền đọc dữ liệu đến", fmtDateTime(item.dataAccessExpiresAt)]
                : null,
            ]}
          />
          {item.pagesError ? (
            <Alert severity="warning" sx={{ mt: 2 }}>
              Chưa lấy được danh sách trang của tài khoản này. {viFb(item.pagesError)}
            </Alert>
          ) : null}
          <div style={{ marginTop: 16 }}>
            <Fold title={`Xem ${item.pageCount ?? 0} trang của tài khoản này`}>
              {pages.length ? (
                <ul className="lv-notes">
                  {pages.map((p) => (
                    <li key={p.id}>
                      <span className="lv-name">{p.name}</span> <span className="lv-mono">{p.id}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="kit-sub">Tài khoản này không quản lý trang nào.</span>
              )}
            </Fold>
          </div>
        </>
      ) : (
        <Alert severity="error">
          {viFb(item.message) || "Facebook không nhận mã này nữa."} Hãy thêm mã mới của cùng tài khoản, rồi
          xoá mã cũ này.
        </Alert>
      )}
      <Fold>
        <Facts
          rows={[
            ["Mã kết nối (đã che)", <span className="lv-mono" key="t">{item.preview}</span>],
            item.owner?.id ? ["Mã tài khoản", item.owner.id] : null,
            live && Array.isArray(item.scopes) && item.scopes.length
              ? ["Quyền đã cấp", item.scopes.join(", ")]
              : null,
          ]}
        />
      </Fold>
    </Section>
  );
}

export default function FbBootTokensPage() {
  const { data, isFetching, refetch, isError, error } = useInspectBootTokensQuery();
  const [addBootToken, { isLoading: adding }] = useAddBootTokenMutation();
  const [deleteBootToken, { isLoading: deleting }] = useDeleteBootTokenMutation();

  const [tokenInput, setTokenInput] = useState("");
  const [isShort, setIsShort] = useState(false);
  const [appId, setAppId] = useState("");
  const [appSecret, setAppSecret] = useState("");

  const items = data?.items || [];
  const dead = data?.deadCount ?? 0;

  const onAdd = async () => {
    const val = tokenInput.trim();
    if (!val) return;
    const body = isShort ? { shortToken: val } : { token: val };
    if (isShort && appId.trim()) body.appId = appId.trim();
    if (isShort && appSecret.trim()) body.appSecret = appSecret.trim();
    try {
      const res = await addBootToken(body).unwrap();
      toast.success(
        `Đã thêm tài khoản ${res.owner?.name || ""} với ${res.pageCount ?? 0} trang. Đang cập nhật kết nối các trang.`
      );
      setTokenInput("");
      setAppId("");
      setAppSecret("");
    } catch (err) {
      toast.error(errText(err, "Chưa thêm được tài khoản"));
    }
  };

  const onDelete = async (item, name) => {
    const ok = await confirmDialog({
      title: "Xoá tài khoản Facebook này?",
      text: `Mã kết nối của "${name}" sẽ bị xoá khỏi hệ thống. Muốn dùng lại phải lấy mã mới từ Facebook.`,
      items: item.pageCount
        ? [`${item.pageCount} trang của tài khoản này có thể không phát trực tiếp được nữa`]
        : undefined,
      confirm: "Xoá tài khoản",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteBootToken(item.fingerprint).unwrap();
      toast.success("Đã xoá tài khoản. Đang cập nhật kết nối các trang.");
    } catch (err) {
      toast.error(errText(err, "Chưa xoá được tài khoản"));
    }
  };

  let health = null;
  if (data && !isError) {
    if (!items.length) {
      health = (
        <Health
          tone="warn"
          title="Chưa có tài khoản Facebook nào"
          text="Hệ thống chưa phát được lên trang Facebook nào. Thêm mã của tài khoản quản lý trang ở bên dưới."
        />
      );
    } else if (dead) {
      health = (
        <Health
          tone="bad"
          title={`${dead} tài khoản mất kết nối`}
          text="Các trang của tài khoản đó có thể không phát được. Lấy mã mới từ Facebook rồi thêm lại ở bên dưới."
        />
      );
    } else {
      health = (
        <Health
          tone="good"
          title="Mọi tài khoản đều kết nối tốt"
          text={`${items.length} tài khoản, quản lý ${data.uniquePageCount ?? 0} trang Facebook.`}
        />
      );
    }
  }

  let list;
  if (isError) {
    list = <LoadError error={error} what="danh sách tài khoản" onRetry={refetch} />;
  } else if (!data) {
    list = (
      <Section title="Đang hỏi Facebook về từng tài khoản" flush>
        <LoadingRows rows={2} />
      </Section>
    );
  } else if (!items.length) {
    list = (
      <Section>
        <Empty
          icon="person_add"
          title="Danh sách đang trống"
          text="Mỗi tài khoản Facebook chỉ cần thêm một lần, hệ thống tự lấy mọi trang tài khoản đó quản lý."
        />
      </Section>
    );
  } else {
    // Tài khoản hỏng lên trước để thấy ngay
    list = [...items]
      .sort((a, b) => Number(Boolean(a.valid)) - Number(Boolean(b.valid)))
      .map((item) => (
        <Account
          key={item.fingerprint || item.index}
          item={item}
          onDelete={onDelete}
          deleting={deleting}
        />
      ));
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Các tài khoản Facebook cho phép hệ thống phát trực tiếp lên trang của họ. Một tài khoản dùng chung cho mọi trang tài khoản đó quản lý."
        actions={
          <Button variant="outlined" color="inherit" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? "Đang kiểm tra…" : "Kiểm tra lại"}
          </Button>
        }
      />
      <div className="kit-stack">
        {health}
        {items.length ? (
          <Stats
            items={[
              { label: "Tài khoản", value: data?.count ?? 0 },
              { label: "Kết nối tốt", value: data?.liveCount ?? 0 },
              { label: "Mất kết nối", value: dead, tone: dead ? "bad" : undefined },
              { label: "Trang Facebook", value: data?.uniquePageCount ?? 0, note: "Không tính trùng" },
            ]}
          />
        ) : null}
        {list}

        <Section
          title="Thêm tài khoản Facebook"
          desc="Dán mã kết nối của tài khoản đang là quản trị viên các trang cần phát."
        >
          <div className="lv-form">
            <TextField
              label={isShort ? "Mã ngắn hạn" : "Mã dài hạn"}
              placeholder="Bắt đầu bằng EAA"
              type="password"
              autoComplete="off"
              fullWidth
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              helperText="Mã được che khi nhập. Mã hỏng hoặc hết hạn sẽ bị từ chối, không ghi vào hệ thống."
            />
            <SwitchRow
              label="Đây là mã ngắn hạn"
              hint="Hệ thống đổi sang mã dài hạn trước khi lưu. Bật khi mã vừa lấy từ công cụ của Facebook."
              checked={isShort}
              onChange={setIsShort}
            />
            {isShort ? (
              <div className="lv-two">
                <TextField
                  label="Mã ứng dụng Facebook"
                  fullWidth
                  value={appId}
                  onChange={(e) => setAppId(e.target.value)}
                  helperText="Để trống thì dùng ứng dụng mặc định của hệ thống."
                />
                <TextField
                  label="Khoá bí mật của ứng dụng"
                  type="password"
                  autoComplete="off"
                  fullWidth
                  value={appSecret}
                  onChange={(e) => setAppSecret(e.target.value)}
                  helperText="Chỉ cần khi điền mã ứng dụng riêng."
                />
              </div>
            ) : null}
            <div className="kit-row">
              <Button variant="contained" onClick={onAdd} disabled={adding || !tokenInput.trim()}>
                {adding ? "Đang thêm…" : "Thêm tài khoản"}
              </Button>
            </div>
          </div>
          <div style={{ marginTop: 16 }}>
            <Fold title="Cách lấy mã từ Facebook">
              <ol className="lv-steps">
                <li>Đăng nhập Facebook bằng tài khoản quản trị viên của các trang.</li>
                <li>
                  Mở công cụ Graph API Explorer, chọn đủ quyền:{" "}
                  <span className="lv-mono">
                    pages_show_list, pages_read_engagement, pages_manage_posts, pages_manage_metadata,
                    publish_video
                  </span>
                  .
                </li>
                <li>Bấm tạo mã, chép mã rồi dán vào ô trên và bật &quot;Đây là mã ngắn hạn&quot;.</li>
                <li>
                  Thêm xong, vào{" "}
                  <Link className="lv-link" to="/admin/fb-tokens">
                    Kết nối trang Facebook
                  </Link>{" "}
                  bấm Kiểm tra tất cả để chắc các trang đã dùng được.
                </li>
              </ol>
            </Fold>
            <Fold>
              Danh sách này lưu ở cấu hình <span className="lv-mono">FB_BOOT_LONG_USER_TOKEN</span>. Ứng dụng
              mặc định lấy từ <span className="lv-mono">FB_APP_ID</span>.
            </Fold>
          </div>
        </Section>
      </div>
      <Footer />
    </DashboardLayout>
  );
}
