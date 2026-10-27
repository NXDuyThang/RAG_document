export const INVALID_CREDENTIALS_MESSAGE = "Tên đăng nhập hoặc mật khẩu không đúng.";
export const AUTH_SERVICE_MESSAGE = "Dịch vụ xác thực đang tạm thời không khả dụng hoặc chưa được cấu hình.";
export const AUTH_TIMEOUT_MESSAGE = "Hệ thống xác thực phản hồi quá lâu. Vui lòng thử đăng nhập lại.";

export function loginErrorMessage(status: number): string {
  if (status === 401) return INVALID_CREDENTIALS_MESSAGE;
  if (status === 400) return "Dữ liệu đăng nhập không hợp lệ.";
  if (status === 429) return "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau.";
  return AUTH_SERVICE_MESSAGE;
}
