export interface HealthResponse {
  status: "ok";
  timestamp: string;
}

export interface ErrorResponse {
  error: { code: string; message: string; details?: Array<Record<string, unknown>> };
  request_id: string;
}

export type Role = "ADMIN" | "USER";
export type UserStatus = "ACTIVE" | "LOCKED";

export interface UserDto {
  id: string;
  username: string;
  display_name: string;
  email: string | null;
  role: Role;
  department_id: string | null;
  status: UserStatus;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LoginResponse {
  data: {
    access_token: string;
    token_type: "Bearer";
    expires_in: number;
    user: UserDto;
  };
}
