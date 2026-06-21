export type JwtPayload = {
  sub: string; // userId
  schoolId: string;
  permissions: string[];
  tokenVersion: number;
};
