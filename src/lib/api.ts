import type {
  ApiErrorPayload,
  DocumentDetail,
  DocumentListResponse,
  JSONContent,
  ShareEntry,
  SharePermission,
  User,
} from '@shared/types';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errPayload = payload as Partial<ApiErrorPayload> | null;
    const code = errPayload?.error?.code ?? 'REQUEST_FAILED';
    const message =
      errPayload?.error?.message ?? `Request failed with status ${response.status}.`;
    throw new ApiClientError(response.status, code, message);
  }

  return payload as T;
}

function userHeaders(activeUserId: string): Record<string, string> {
  return {
    'X-Demo-User-Id': activeUserId,
  };
}

export async function fetchUsers(): Promise<{ users: User[]; demoAuthNotice: string }> {
  const response = await fetch('/api/users');
  return parseResponse(response);
}

export async function fetchDocuments(
  activeUserId: string,
  query?: string,
  signal?: AbortSignal,
): Promise<DocumentListResponse> {
  const params = new URLSearchParams();
  if (query && query.trim()) {
    params.set('q', query.trim());
  }
  const suffix = params.toString() ? `?${params.toString()}` : '';
  const response = await fetch(`/api/documents${suffix}`, {
    headers: userHeaders(activeUserId),
    signal,
  });
  return parseResponse(response);
}

export async function fetchDocument(
  activeUserId: string,
  documentId: string,
  signal?: AbortSignal,
): Promise<{ document: DocumentDetail }> {
  const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}`, {
    headers: userHeaders(activeUserId),
    signal,
  });
  return parseResponse(response);
}

export async function createDocument(
  activeUserId: string,
  payload: { title?: string; contentJson?: JSONContent },
): Promise<{ document: DocumentDetail }> {
  const response = await fetch('/api/documents', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...userHeaders(activeUserId),
    },
    body: JSON.stringify(payload),
  });
  return parseResponse(response);
}

export async function updateDocument(
  activeUserId: string,
  documentId: string,
  payload: { title?: string; contentJson?: JSONContent; expectedUpdatedAt?: string },
): Promise<{ document: DocumentDetail }> {
  const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...userHeaders(activeUserId),
    },
    body: JSON.stringify(payload),
  });
  return parseResponse(response);
}

export async function deleteDocument(
  activeUserId: string,
  documentId: string,
): Promise<{ deleted: boolean; id: string }> {
  const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}`, {
    method: 'DELETE',
    headers: userHeaders(activeUserId),
  });
  return parseResponse(response);
}

export async function importDocumentFile(
  activeUserId: string,
  file: File,
  customTitle?: string,
): Promise<{ document: DocumentDetail; importedFormat: '.txt' | '.md' }> {
  const formData = new FormData();
  formData.append('file', file);
  if (customTitle && customTitle.trim()) {
    formData.append('title', customTitle.trim());
  }

  const response = await fetch('/api/documents/import', {
    method: 'POST',
    headers: userHeaders(activeUserId),
    body: formData,
  });
  return parseResponse(response);
}

export async function fetchDocumentShares(
  activeUserId: string,
  documentId: string,
): Promise<{ owner: { id: string; name: string; email: string }; shares: ShareEntry[] }> {
  const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/shares`, {
    headers: userHeaders(activeUserId),
  });
  return parseResponse(response);
}

export async function shareDocument(
  activeUserId: string,
  documentId: string,
  payload: { email: string; permission: SharePermission },
): Promise<{ share: ShareEntry; shares: ShareEntry[]; updated: boolean }> {
  const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/share`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...userHeaders(activeUserId),
    },
    body: JSON.stringify(payload),
  });
  return parseResponse(response);
}

export async function revokeDocumentShare(
  activeUserId: string,
  documentId: string,
  targetUserId: string,
): Promise<{ removed: boolean; shares: ShareEntry[] }> {
  const response = await fetch(
    `/api/documents/${encodeURIComponent(documentId)}/shares/${encodeURIComponent(targetUserId)}`,
    {
      method: 'DELETE',
      headers: userHeaders(activeUserId),
    },
  );
  return parseResponse(response);
}
