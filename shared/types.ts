export type SharePermission = 'viewer' | 'editor';
export type DocumentAccess = 'owner' | SharePermission;

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface JSONContent {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: JSONContent[];
  marks?: Array<{
    type: string;
    attrs?: Record<string, unknown>;
  }>;
  text?: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  permission: DocumentAccess;
  excerpt: string;
  shareCount: number;
  wordCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ShareEntry {
  id: string;
  documentId: string;
  userId: string;
  userName: string;
  userEmail: string;
  permission: SharePermission;
  createdAt: string;
}

export interface DocumentDetail {
  id: string;
  title: string;
  contentJson: JSONContent;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  permission: DocumentAccess;
  shareCount: number;
  createdAt: string;
  updatedAt: string;
  shares: ShareEntry[];
}

export interface DocumentListResponse {
  owned: DocumentSummary[];
  shared: DocumentSummary[];
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
