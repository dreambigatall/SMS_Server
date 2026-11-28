export type ApiSuccessResponse<T = unknown, TMeta = unknown> = {
  success: true;
  message: string;
  data: T;
  meta: TMeta | null;
};

export type ApiErrorResponse<TDetails = unknown> = {
  success: false;
  message: string;
  error: {
    code: string;
    statusCode: number;
    details: TDetails | null;
  };
  data: null;
  meta: null;
};

export type ApiPaginatedPayload<T = unknown, TMeta = unknown> = {
  data: T;
  meta: TMeta;
};
