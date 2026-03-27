// Augment Hono's ContextVariableMap so c.get('user') is typed
import type { JWTPayload } from '../middleware/auth';

declare module 'hono' {
  interface ContextVariableMap {
    user: JWTPayload;
  }
}
