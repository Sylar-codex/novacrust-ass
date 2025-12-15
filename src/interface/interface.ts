export interface EmailOptions {
  subject: string;
  recipient: string | undefined;
  bcc?: string | string[];
  template: string;
  firstName: string;
  param?: string | object;
  loginEmail?: string;
  transferId?: string;
  amount?: number;
  total_balance?: number;
}

export interface IResponse<T = any> {
  message: string;
  data?: T;
}

export interface JwtUserPayload {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
  deviceToken?: string | null;
}
