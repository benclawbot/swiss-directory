// Shared types for the Swiss Directory API
export type JWTPayload = {
  sub: string;       // user ID
  email: string;
  role: string;
  iat: number;
  exp: number;
};

// Extend Hono context with JWT user
import 'hono';

declare module 'hono' {
  interface ContextVariableMap {
    user: JWTPayload;
  }
}
