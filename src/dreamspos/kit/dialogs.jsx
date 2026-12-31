// Hộp xác nhận và hộp nhập nhanh dùng chung, thay cho window.confirm / prompt / alert của trình duyệt.
//   if (!(await confirmDialog({ title: "Xoá giải này?", text: "…", confirm: "Xoá giải", danger: true }))) return;
//   const note = await promptDialog({ title: "Lý do từ chối", label: "Lý do" }); // null khi bấm Huỷ
/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "dreamspos/ui";

let queue = [];
let notify = null;
const push = (item) =>
  new Promise((resolve) => {
    queue = [...queue, { ...item, resolve, id: `${Date.now()}-${Math.random()}` }];
    if (notify) notify(queue);
  });

const asOptions = (o) => (typeof o === "string" ? { title: o } : o || {});

export const confirmDialog = (options) => push({ kind: "confirm", ...asOptions(options) });
export const promptDialog = (options) => push({ kind: "prompt", ...asOptions(options) });

function Ask({ item, onDone }) {
  const { kind, title, text, items, confirm, cancel = "Huỷ", danger, typeToConfirm } = item;
  const [value, setValue] = useState(String(item.value ?? ""));
  const [open, setOpen] = useState(true);
  const answered = useRef(false);
  const isPrompt = kind === "prompt";
  const bad = isPrompt && item.validate ? item.validate(value) : "";
  const blocked =
    (isPrompt && item.required && !value.trim()) ||
    Boolean(bad && value !== "") ||
    Boolean(typeToConfirm && value.trim() !== String(typeToConfirm).trim());
  const finish = (yes) => {
    if (answered.current) return;
    answered.current = true;
    setOpen(false);
    const no = isPrompt ? null : false;
    const ok = isPrompt ? value : true;
    item.resolve(yes ? ok : no);
    setTimeout(onDone, 160);
  };
  const submit = (e) => {
    e.preventDefault();
    if (!blocked) finish(true);
  };
  return (
    <Dialog open={open} onClose={() => finish(false)} maxWidth="xs" fullWidth>
      <form onSubmit={submit} className="kit-ask">
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>
          {text ? <p className="kit-ask-text">{text}</p> : null}
          {items?.length ? (
            <ul className="kit-ask-list">
              {items.map((t) => (
                <li key={String(t)}>{t}</li>
              ))}
            </ul>
          ) : null}
          {isPrompt || typeToConfirm ? (
            <TextField
              autoFocus
              fullWidth
              label={typeToConfirm ? `Gõ "${typeToConfirm}" để xác nhận` : item.label}
              placeholder={item.placeholder}
              value={value}
              type={item.type || "text"}
              multiline={Boolean(item.multiline)}
              minRows={item.multiline ? 3 : undefined}
              onChange={(e) => setValue(e.target.value)}
              error={Boolean(bad && value !== "")}
              helperText={(value !== "" && bad) || item.hint}
            />
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => finish(false)}>
            {cancel}
          </Button>
          <Button
            type="submit"
            variant="contained"
            color={danger ? "error" : "primary"}
            disabled={blocked}
            autoFocus={!isPrompt && !typeToConfirm && !danger}
          >
            {confirm || (isPrompt ? "Lưu" : "Đồng ý")}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export function DialogHost() {
  const [list, setList] = useState(queue);
  useEffect(() => {
    notify = setList;
    setList(queue);
    return () => {
      notify = null;
    };
  }, []);
  const item = list[0];
  if (!item) return null;
  return (
    <Ask
      key={item.id}
      item={item}
      onDone={() => {
        queue = queue.filter((q) => q.id !== item.id);
        setList(queue);
      }}
    />
  );
}
