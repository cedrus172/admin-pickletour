// Đầu trang: khung quản trị luôn in tên trang + đường dẫn. Trang chỉ cần khai phần riêng của mình:
//   <PageTop desc="Một câu nói trang này để làm gì" actions={<Button>Thêm</Button>} />
//   <PageTop title={tournament.name} desc="…" back="/admin/tournaments" />
// Nội dung được đưa lên đúng chỗ trong khung, nên không còn cảnh một trang có hai tiêu đề.
/* eslint-disable react/prop-types */
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import Icon from "@mui/material/Icon";

const slots = {};
const subs = new Set();
let version = 0;
const setSlot = (name, node) => {
  if (slots[name] === node) return;
  slots[name] = node;
  version += 1;
  subs.forEach((f) => f());
};
const refs = {
  title: (n) => setSlot("title", n),
  desc: (n) => setSlot("desc", n),
  actions: (n) => setSlot("actions", n),
};
const subscribe = (f) => {
  subs.add(f);
  return () => subs.delete(f);
};

// Phần khung (DashboardNavbar) vẽ
export function PageTopSlots({ title, crumbs }) {
  return (
    <div className="page-header kit-top">
      <div className="page-title">
        <h6 className="kit-crumbs">{crumbs}</h6>
        <h4 className="kit-title">
          <span className="kit-title-own" ref={refs.title} />
          <span className="kit-title-default">{title}</span>
        </h4>
        <div className="kit-desc" ref={refs.desc} />
      </div>
      <div className="kit-actions" ref={refs.actions} />
    </div>
  );
}

export function PageTop({ title, desc, actions, back }) {
  useSyncExternalStore(subscribe, () => version);
  return (
    <>
      {title && slots.title ? createPortal(title, slots.title) : null}
      {desc && slots.desc ? createPortal(desc, slots.desc) : null}
      {(actions || back) && slots.actions
        ? createPortal(
            <>
              {back ? (
                <Link className="btn dp-ui dp-btn dp-btn-text dp-tone-default" to={back.to || back}>
                  <Icon fontSize="small">arrow_back</Icon>
                  {back.label || "Quay lại"}
                </Link>
              ) : null}
              {actions}
            </>,
            slots.actions
          )
        : null}
    </>
  );
}
