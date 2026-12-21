/**
 * Tóm tắt một lỗi không lường trước để ghi log chẩn đoán.
 * Mọi giá trị ghi ra đều thuộc một danh sách cố định (tên lỗi chuẩn, mã errno của Node, tên syscall) hoặc
 * là số nguyên an toàn (errno). Mã lạ chỉ ghi `E_khac` / `ERR_khac`. Không bao giờ đọc `message`, `stack`,
 * `path`, `dest`: message của lỗi fs chứa đường dẫn file hồ sơ, stack có thể bị sửa để đưa chuỗi tùy ý vào log.
 * Mỗi thuộc tính chỉ đọc đúng một lần (chống getter đổi giá trị); thuộc tính kế thừa qua prototype được đọc
 * (vì `name` của lỗi Node thật nằm ở prototype) và vẫn an toàn vì giá trị ghi ra luôn nằm trong danh sách cố định.
 * Mọi lỗi khi đọc đều trả `{ name: "khong_doc_duoc" }`.
 */
export type TomTatLoi = { name: string; code?: string; syscall?: string; errno?: number };

const TEN_LOI = new Set([
  "Error", "TypeError", "RangeError", "SyntaxError", "ReferenceError", "URIError", "EvalError",
  "AggregateError", "SystemError", "AbortError", "TimeoutError", "DOMException", "ZodError", "ClinicalError",
]);
const SYSCALL = new Set([
  "open", "close", "read", "write", "rename", "unlink", "rmdir", "mkdir", "stat", "lstat", "fstat", "fsync",
  "fdatasync", "ftruncate", "scandir", "readdir", "access", "copyfile", "realpath", "link", "symlink",
  "readlink", "chmod", "chown", "utime", "futime", "rm", "opendir", "mkdtemp", "watch", "spawn", "connect",
  "getaddrinfo",
]);
// Mã errno thật của libuv/Node cho fs và mạng.
const MA_ERRNO = new Set([
  "EPERM", "EBUSY", "EACCES", "ENOENT", "EEXIST", "EMFILE", "ENFILE", "ENOTEMPTY", "EISDIR", "ENOTDIR",
  "ENOSPC", "EROFS", "EIO", "EXDEV", "ELOOP", "ENAMETOOLONG", "EINVAL", "EAGAIN", "EBADF", "ETIMEDOUT",
  "ECONNREFUSED", "ECONNRESET", "EPIPE", "ECANCELED", "EDQUOT", "ETXTBSY", "ENOMEM", "ENOTSUP",
]);
const DANG_ERRNO = /^E[A-Z0-9]+$/u;

function tomTatMa(code: unknown): string | undefined {
  if (typeof code !== "string") return undefined;
  if (MA_ERRNO.has(code)) return code;
  if (code.startsWith("ERR_")) return "ERR_khac";
  if (DANG_ERRNO.test(code)) return "E_khac";
  return undefined;
}

export function tomTatLoi(error: unknown): TomTatLoi {
  try {
    if (typeof error !== "object" || error === null) return { name: typeof error };
    const e = error as Record<string, unknown>;
    const name = e.name, code = e.code, syscall = e.syscall, errno = e.errno;
    const ket: TomTatLoi = { name: typeof name === "string" && TEN_LOI.has(name) ? name : "khac" };
    const ma = tomTatMa(code);
    if (ma) ket.code = ma;
    if (typeof syscall === "string" && SYSCALL.has(syscall)) ket.syscall = syscall;
    if (typeof errno === "number" && Number.isSafeInteger(errno) && Math.abs(errno) <= 100000) ket.errno = errno;
    return ket;
  } catch {
    return { name: "khong_doc_duoc" };
  }
}
