/* eslint-disable react/prop-types */
import { useRef, useState } from "react";
import Icon from "@mui/material/Icon";

/** Ô thả tệp: kéo thả hoặc bấm để chọn. onFiles nhận mảng File (một phần tử nếu không multiple). */
export default function DropZone({ accept, multiple, onFiles, title, hint, disabled }) {
  const ref = useRef(null);
  const [over, setOver] = useState(false);
  const take = (list) => {
    const files = Array.from(list || []);
    if (files.length) onFiles(multiple ? files : [files[0]]);
  };
  return (
    <button
      type="button"
      className={`ht-drop${over ? " on" : ""}`}
      disabled={disabled}
      onClick={() => ref.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled) take(e.dataTransfer.files);
      }}
    >
      <Icon>upload_file</Icon>
      <strong>{title}</strong>
      {hint ? <small>{hint}</small> : null}
      <input
        ref={ref}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
    </button>
  );
}
