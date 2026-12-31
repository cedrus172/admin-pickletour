// Grid của MUI dùng lề âm để tạo khoảng cách. Khi nằm trực tiếp trong Stack, lề âm bị Stack xoá
// (Stack đặt margin: 0 cho phần tử con) → cả hàng lệch sang phải và tràn khỏi trang.
// Bọc thêm một lớp để Stack tác động vào lớp bọc, còn lưới bên trong giữ đúng lề của nó.
/* eslint-disable react/prop-types, react/jsx-props-no-spreading */
import { forwardRef } from "react";
import MuiGrid from "@mui/material/Grid";

export const Grid = forwardRef(function Grid(props, ref) {
  const { container, item } = props;
  if (container && !item) {
    return (
      <div className="dp-grid-wrap">
        <MuiGrid ref={ref} {...props} />
      </div>
    );
  }
  return <MuiGrid ref={ref} {...props} />;
});

export default Grid;
