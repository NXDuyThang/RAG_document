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
export type MasterStatus = "ACTIVE" | "INACTIVE";
export type AccessLevel = "PUBLIC" | "DEPARTMENT" | "RESTRICTED";
export type DocumentStatus = "PENDING" | "PROCESSING" | "READY" | "FAILED";
export type FileType = "PDF" | "DOCX" | "DOC" | "XLSX";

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

export interface DepartmentDto {
  id: string;
  name: string;
  code: string;
  parent_id: string | null;
  status: MasterStatus;
  created_at: string;
  updated_at: string;
}

export interface CategoryDto {
  id: string;
  name: string;
  code: string;
  description: string | null;
  status: MasterStatus;
  created_at: string;
  updated_at: string;
}

export interface DocumentDto {
  id: string;
  document_code: string | null;
  title: string;
  description: string | null;
  original_file_name: string;
  file_type: FileType;
  mime_type: string;
  file_size: number;
  checksum_sha256: string;
  category_id: string;
  department_id: string;
  access_level: AccessLevel;
  allowed_department_ids?: string[];
  allowed_user_ids?: string[];
  version: string | null;
  status: DocumentStatus;
  processing_attempts?: number;
  processing_error?: { code: string; message: string } | null;
  chunk_count: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export type RelationType = "REFERENCES" | "ATTACHMENT" | "REPLACES" | "RELATED";

export interface DocumentRelationDto {
  id: string;
  source_document_id: string;
  target_document_id: string;
  relation_type: RelationType;
  note: string | null;
  created_by: string;
  created_at: string;
  target_document?: DocumentDto; // To be populated when reading
}
