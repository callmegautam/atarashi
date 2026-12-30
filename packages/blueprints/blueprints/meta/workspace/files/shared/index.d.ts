/** Types both sides compile against. Declarations only, so nothing ships at runtime. */
export interface HealthResponse {
  status: 'ok';
  uptime: number;
}

export type ApiResponse<T> = { success: true; data: T } | { success: false; error: string };
