// Biểu mẫu đang sửa so với bản đã lưu. Khi máy chủ trả dữ liệu mới, những ô đang sửa dở được giữ lại.
import { useCallback, useEffect, useMemo, useState } from "react";

import { diffPaths, updateFormPathValue, valueAt } from "./settingsData";

const same = (v) => v;

// hydrate: dữ liệu máy chủ → biểu mẫu. flat: biểu mẫu → bản đem so sánh (mặc định là chính nó).
// Hai hàm này phải khai báo ngoài component.
export function useDraft(source, hydrate, flat = same) {
  const [state, setState] = useState({ base: null, form: null });

  useEffect(() => {
    if (!source) return;
    setState((prev) => {
      const next = hydrate(source);
      if (!prev.form) return { base: next, form: next };
      const mine = flat(prev.form);
      const form = diffPaths(flat(prev.base), mine).reduce(
        (acc, path) => updateFormPathValue(acc, path, valueAt(mine, path)),
        next
      );
      return { base: next, form };
    });
  }, [source, hydrate, flat]);

  const setForm = useCallback(
    (next) =>
      setState((prev) => ({
        ...prev,
        form: typeof next === "function" ? next(prev.form) : next,
      })),
    []
  );
  const set = useCallback(
    (path, value) => setForm((prev) => updateFormPathValue(prev, path, value)),
    [setForm]
  );
  // Đã lưu xong: bản đang có trở thành bản gốc
  const settle = useCallback((saved) => setState({ base: saved, form: saved }), []);
  const undo = useCallback(() => setState((prev) => ({ ...prev, form: prev.base })), []);

  const changes = useMemo(
    () => (state.form ? diffPaths(flat(state.base), flat(state.form)) : []),
    [state, flat]
  );
  return { form: state.form, base: state.base, changes, set, setForm, settle, undo };
}
