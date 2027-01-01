export type AdminActionResult = { ok: true; message: string } | { ok: false; error: string };

export type AdminUserRow = {
  id: string;
  email: string | null;
  phone: string | null;
  providers: string[];
  createdAtFa: string;
  lastActivityFa: string | null;
  lifecycleState: string;
  lifecycleLabel: string;
  warningSentFa: string | null;
  scheduledDeletionFa: string | null;
  suspended: boolean;
  isAdmin: boolean;
  userLabel: string;
};

export type AdminEventRow = {
  id: string;
  userLabel: string;
  eventLabel: string;
  channel: string | null;
  status: 'ok' | 'failed' | 'skipped';
  detail: string | null;
  createdAtFa: string;
};

export type AdminAuditRow = {
  id: string;
  actorLabel: string;
  actionLabel: string;
  targetLabel: string;
  createdAtFa: string;
};

export type AdminSmsRow = {
  id: string;
  purposeLabel: string;
  status: string;
  providerStatus: number | null;
  createdAtFa: string;
};

export type AdminMetrics = {
  totalUsers: number;
  activeUsers: number;
  warningSent: number;
  deletionPending: number;
  suspended: number;
  failedSms: number;
  failedLifecycle: number;
};
