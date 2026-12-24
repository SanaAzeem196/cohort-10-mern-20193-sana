export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  location: string;
  avatar: string | null;
  createdAt: Date;
  settings: {
    autosave: boolean;
    defaultCategory: string | null;
  };
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
