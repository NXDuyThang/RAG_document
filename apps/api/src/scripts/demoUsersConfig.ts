export interface DemoUserPasswords {
  admin: string;
  employee: string;
}

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

function requirePassword(name: string, value: string | undefined): string {
  if (value === undefined || value.length < MIN_PASSWORD_LENGTH || value.length > MAX_PASSWORD_LENGTH) {
    throw new Error(`${name} must contain 8-128 characters`);
  }
  return value;
}

export function readDemoUserPasswords(source: NodeJS.ProcessEnv): DemoUserPasswords {
  const admin = requirePassword("DEMO_ADMIN_PASSWORD", source.DEMO_ADMIN_PASSWORD);
  const employee = requirePassword("DEMO_EMPLOYEE_PASSWORD", source.DEMO_EMPLOYEE_PASSWORD);
  if (admin === employee) throw new Error("Demo accounts must use different passwords");
  return { admin, employee };
}
