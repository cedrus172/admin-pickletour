// Tải một tệp lớn lên theo từng phần 8 MB, bốn phần cùng lúc, mỗi phần thử lại tối đa năm lần
import {
  useMultipartInitMutation,
  useMultipartUploadPartMutation,
  useMultipartCompleteMutation,
} from "slices/filesApiSlice";

const CHUNK = 8 * 1024 * 1024;
const PARALLEL = 4;

export default function useChunkUpload() {
  const [multipartInit] = useMultipartInitMutation();
  const [multipartUploadPart] = useMultipartUploadPartMutation();
  const [multipartComplete] = useMultipartCompleteMutation();

  return async (file, { category, onProgress }) => {
    const init = await multipartInit({
      fileName: file.name,
      size: file.size,
      mime: file.type || "application/octet-stream",
      category,
      chunkSize: CHUNK,
    }).unwrap();
    const { uploadId, totalParts } = init;
    const size = init.chunkSize || CHUNK;

    const parts = [];
    for (let p = 1; p <= totalParts; p += 1) {
      const start = (p - 1) * size;
      parts.push({ p, start, end: Math.min(file.size, start + size) });
    }

    let doneBytes = 0;
    let lastBytes = 0;
    let lastTick = performance.now();
    const report = (bytes) => {
      const sec = (performance.now() - lastTick) / 1000;
      const bps = sec > 0 ? Math.max(0, bytes - lastBytes) / sec : 0;
      onProgress({
        pct: Math.min(99, Math.floor((bytes / file.size) * 100)),
        bps,
        eta: bps > 0 ? (file.size - bytes) / bps : Infinity,
      });
    };

    const worker = async () => {
      while (parts.length) {
        const { p, start, end } = parts.shift();
        const blob = file.slice(start, end);
        for (let attempts = 0; ; ) {
          try {
            await multipartUploadPart({
              uploadId,
              partNo: p,
              blob,
              contentRange: `bytes ${start}-${end - 1}/${file.size}`,
              checksum: undefined,
              onUploadProgress: (e) => report(doneBytes + (e.loaded || 0)),
            }).unwrap();
            doneBytes += blob.size;
            report(doneBytes);
            lastTick = performance.now();
            lastBytes = doneBytes;
            break;
          } catch (err) {
            attempts += 1;
            if (attempts >= 5) throw err;
            const wait = 300 * 2 ** attempts;
            await new Promise((r) => {
              setTimeout(r, wait);
            });
          }
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, totalParts || 1) }, worker));
    await multipartComplete(uploadId).unwrap();
    onProgress({ pct: 100, bps: 0, eta: 0 });
  };
}
