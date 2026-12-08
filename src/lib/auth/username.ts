const USERNAME_REGEX = /^[a-z0-9_.-]{3,32}$/;

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export function isValidUsername(input: string): boolean {
  return USERNAME_REGEX.test(normalizeUsername(input));
}

export function usernameToEmail(username: string): string {
  const normalized = normalizeUsername(username);
  if (!isValidUsername(normalized)) {
    throw new Error(
      "ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษหรือตัวเลข 3-32 ตัวอักษร (a-z, 0-9, _, ., -)"
    );
  }
  return `${normalized}@shop.local`;
}
