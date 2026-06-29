export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

// In-memory store
export const users: User[] = [];

let nextUserId = 1;

export function generateUserId(): string {
  return String(nextUserId++);
}

export function findUserByEmail(email: string): User | undefined {
  return users.find((u) => u.email.toLowerCase() === email.toLowerCase());
}

export function findUserById(id: string): User | undefined {
  return users.find((u) => u.id === id);
}
