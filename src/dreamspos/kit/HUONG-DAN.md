# Quy ước dựng trang quản trị

Mục tiêu: người vận hành (không phải lập trình viên) mở trang ra là biết đang xem gì, việc cần làm nằm ở
đâu, bấm nút nào thì chuyện gì xảy ra. Trang mẫu: `layouts/tournament/TournamentsListPage.jsx`.

## Khung trang

```jsx
<DashboardLayout>
  <DashboardNavbar />                       {/* đã in sẵn tên trang + đường dẫn */}
  <PageTop desc="Một câu trang này để làm gì" actions={<Button variant="contained">Việc chính</Button>} />
  <div className="kit-stack"> … </div>
  <Footer />
</DashboardLayout>
```

- Không in lại tên trang trong nội dung. Tên trang lấy từ `routes.js`; trang chi tiết truyền `title` cho `PageTop`.
- Một trang có tối đa MỘT nút nổi (`contained`). Các nút khác dùng `outlined color="inherit"` hoặc nằm trong `MoreMenu`.
- `kit-stack` xếp dọc, `kit-split` hai cột (chính, phụ), `kit-cols` các cột đều. Không tự đặt lề ngoài cho trang.

## Có sẵn trong `dreamspos/kit`

| Thành phần | Dùng khi |
|---|---|
| `PageTop` | đầu trang: mô tả, nút, tiêu đề riêng, quay lại |
| `Section` | thẻ có tiêu đề (`flush` khi bên trong là bảng hoặc danh sách) |
| `Stats` | hàng số liệu; thẻ có `onClick` + `active` thì dùng luôn làm bộ lọc |
| `FilterBar`, `SearchBox`, `Pick`, `Segments` | thanh lọc; truyền `onClear` khi đang lọc |
| `Tag`, `StatusTag`, `statusOf` | trạng thái, nhãn tiếng Việt trong `labels.js` |
| `MoreMenu` | thao tác ít dùng, thao tác nguy hiểm |
| `Empty` | không có dữ liệu: nói vì sao và làm gì tiếp |
| `SwitchRow` | bật tắt một tính năng, có câu giải thích hệ quả |
| `Facts` | cặp tên và giá trị |
| `Fold` | mã, JSON, tên biến môi trường và thứ chỉ kỹ thuật cần |
| `confirmDialog`, `promptDialog` | thay `window.confirm / prompt / alert` (báo kết quả thì dùng `toast`) |
| `fmtDate, fmtDateTime, fmtDateRange, fmtRelative, fmtNumber, fmtMoney, fmtRating, fmtBytes, fmtDuration` | mọi ngày, giờ, số, tiền |

Nút, ô nhập, hộp thoại, bảng vẫn lấy từ `dreamspos/ui`. Bảng đơn giản dùng `<table className="kit-table">`.

## Chữ

- Tiếng Việt đủ dấu, viết hoa chữ đầu câu. Không để lọt tiếng Anh hay tên biến: bracket → giai đoạn,
  match → trận, stage → giai đoạn, user → người dùng, token → mã kết nối, refresh → tải lại, monitor → theo dõi,
  cooldown → thời gian nghỉ, lease → đang được dùng, export → xuất, socket OK → đang cập nhật trực tiếp.
  Tên riêng giữ nguyên: Facebook, YouTube, Google Drive, Zalo, OTP, AI.
- Nút là động từ nói đúng việc: "Lưu thay đổi", "Gửi thông báo", "Xoá giải". Cùng một việc giữ cùng một tên.
- Mã nội bộ (ObjectId, pageId) không hiện ở chỗ chính. Cần thì để trong `Fold` hoặc nút chép mã.
- Lỗi: nói chuyện gì xảy ra và làm gì tiếp. Hộp xác nhận: nói rõ cái gì mất, có lấy lại được không.
- Trạng thái máy chủ trả tiếng Anh phải qua `labels.js`. Không dùng biểu tượng cảm xúc trong giao diện.
- Không dùng gạch ngang dài nối câu.

## Hình thức

- Màu lấy từ `--dp-*` và `--kit-*`, không viết mã màu cứng: trang phải đọc được ở cả nền sáng và nền tối.
- Màu dùng để báo trạng thái, không trang trí. Số bình thường để màu chữ; chỉ tô khi tốt, cần chú ý hoặc hỏng.
- Không cắt chữ người dùng cần đọc. Bảng rộng cuộn trong khung của nó, cột thao tác luôn nhìn thấy.
- Màn 390 px không được cuộn ngang cả trang.
- Đủ bốn trạng thái: đang tải, trống, lỗi (có nút tải lại), có dữ liệu.
