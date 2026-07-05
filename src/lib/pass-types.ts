export type PassView = {
  id: string;
  schoolId: string;
  studentRef: string;
  issuedBy: string;
  codeHash: string;
  destination: string;
  durationSecs: number;
  status: "waiting" | "active" | "overdue" | "returned" | "expired" | "canceled";
  createdAt: number;
  expiresAt: number;
  checkedOutAt?: number;
  dueAt?: number;
  checkedInAt?: number;
  canceledAt?: number;
  studentName: string;
  schoolStudentId: string;
  issuedByName: string;
};
