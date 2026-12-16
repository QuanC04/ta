import { z } from 'zod';

export const loginSchema = z.object({
  // Bounded so a huge body is refused before it is hashed.
  password: z.string().min(1).max(200),
});
export type LoginRequest = z.infer<typeof loginSchema>;

export interface LoginResponse {
  accessToken: string;
  /** Seconds until the token expires; the app then asks for the password again. */
  expiresIn: number;
}
