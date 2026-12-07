import { UPLOAD_PHOTO_PATH } from '../constants/api.constants';
import { doRefresh, notifySessionInvalid } from './api';
import { getAccessToken } from './authStorage';

export type UploadedPhoto = {
  _id: string;
  urls: Record<string, string>;
  fileType?: 'image' | 'pdf';
  pdfMetadata?: Record<string, unknown>;
};

type UploadPhotoResponse = { data: { results: UploadedPhoto } };

// The tRPC server answers uploads as plain HTTP on the origin that serves `/trpc`.
const uploadUrl = (path: string): string =>
  `${(process.env.NEXT_PUBLIC_TRPC_URL ?? '').replace(/\/trpc\/?$/, '')}${path}`;

export const photoUploadUrl = (): string => uploadUrl(UPLOAD_PHOTO_PATH);

const postForm = (path: string, formData: FormData): Promise<Response> => {
  const token = getAccessToken();
  return fetch(uploadUrl(path), {
    method: 'POST',
    body: formData,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  }).catch(() => {
    throw new Error('Network Error');
  });
};

// Same shape as the axios rejection parseMessageFromError reads (`response.data.error`).
const uploadError = async (response: Response): Promise<Error> => {
  const data = await response.json().catch(() => undefined);
  if (!data) {
    return Object.assign(new Error('Something went wrong'), {
      response: { status: response.status, data },
    });
  }
  const message =
    typeof data.error === 'string'
      ? data.error
      : `Request failed with status code ${response.status}`;
  return Object.assign(new Error(message), {
    response: { status: response.status, data },
  });
};

// Like the tRPC client: a 401 refreshes once through the shared lock and retries.
export const uploadForm = async <T>(
  path: string,
  formData: FormData,
  // shortcut: unused; callers still pass their old switch group, drop it with them.
  _group?: string,
): Promise<{ data: T }> => {
  let response = await postForm(path, formData);
  if (response.status === 401) {
    const refreshed = await doRefresh().then(
      () => true,
      (refreshError: { silentAuthRedirect?: boolean }) => {
        if (!refreshError?.silentAuthRedirect) notifySessionInvalid();
        return false;
      },
    );
    if (refreshed) response = await postForm(path, formData);
  }
  if (!response.ok) throw await uploadError(response);
  return { data: await response.json() };
};

export const uploadPhoto = (formData: FormData): Promise<UploadPhotoResponse> =>
  uploadForm<UploadPhotoResponse['data']>(UPLOAD_PHOTO_PATH, formData);
